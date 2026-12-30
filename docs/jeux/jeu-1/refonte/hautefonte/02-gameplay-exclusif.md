# Hautefonte: les gameplays exclusifs à la ville

Auteur: game-designer, 2026-12-04. Demande du client: « introduire des gameplays innovants et exclusifs à la zone pour varier le feeling ». Aubrune se joue avec les mains calmes (arroser, pêcher, couper). Hautefonte doit se jouer **avec la parole et l'horloge**: se coordonner, croiser, se retrouver, tenir un rythme à deux.

## 1. Principes communs aux six mécaniques

- **Deux joueurs toujours, jamais un spectateur.** Chaque mécanique donne à chacun un poste actif et une information que l'autre n'a pas; la parole est l'outil. Aucun signal ni émote entre joueurs (R14): on se parle.
- **Un seul des deux présent dans le lieu** (l'autre est ailleurs dans Hautefonte, ou à Aubrune): seul, le joueur passe d'un poste à l'autre avec un temps de trajet, comme à Aubrune (cahier 6.3). Seuls Midi pile et la Vitrine acceptent un habitant suppléant au poste vide, à 60 % des gains; aucun habitant ne tient le pupitre des Rapprochements, la régie du Poste ni le triporteur, car il annulerait l'asymétrie. CA-31 ne vise qu'Aubrune: à Hautefonte, le seul dénouement qui exige les deux joueurs est le conseil suivi du classeur (comptés comme un seul dénouement), en plus du train et du repas spécial (cahier 2.1). L'étape `nuit-9bis` se joue seul.
- **Jamais d'échec qui coûte un objet rare ou un lieu de l'histoire.** Une mécanique ratée donne moins (pourboire, étoile, indice), jamais rien de perdu (cahier 2.4).
- **Aide réglable par joueur** (0, 25, 50 %): elle ne touche que les fenêtres et les indices du poste de ce joueur (accueil du coup de feu, freinage du triporteur, champs qui clignotent), jamais plus de 50 %. Ce qui est partagé (patience des clients, attentes aux arrêts, repères du Poste) suit le réglage le plus haut des deux joueurs, et l'écran le dit (« Aide partagée: 50 % »). Chaque mécanique dit ce qu'elle élargit.
- **Déconnexion d'un joueur**: le jeu se met en pause pour l'autre (cahier 4.11), la mécanique reprend à l'état exact.
- **Touches** (cahier 5, lues par `KeyboardEvent.code`): Z, Q, S, D pour se déplacer ou viser, Espace pour l'action, Maj pour l'effort, A et E (ou flèches) pour tourner la caméra, C carnet, G coup d'œil, X ranger, Échap pause. **Tout se joue au clavier**; la souris est un complément (indiqué pour chaque mécanique).
- **Tout est donnée.** Chaque mécanique est un nouveau type de contenu: un schéma, un gabarit commenté, une recette d'ajout de dix lignes, un test « exemplaire factice » (CLAUDE.md, gabarits). Les briques sont nommées en fin de section.
- **Chaque mécanique a une version simple** (une scène ou un dialogue) que la suite principale peut utiliser tant que la mécanique n'est pas développée: aucune étape de l'histoire ne dépend d'une mécanique qui n'existerait pas (fichier 05, section 1).

## 2. Les six mécaniques, de la plus sûre à la plus ambitieuse

| Rang | Mécanique                                              | Ce qu'elle apporte                               | Risque de développement                                                | Dépend de                                   |
| ---- | ------------------------------------------------------ | ------------------------------------------------ | ---------------------------------------------------------------------- | ------------------------------------------- |
| 1    | **Les Rapprochements**: l'enquête dans les archives    | croiser des papiers à deux, le cœur de l'enquête | moyen (interface de documents, aucune physique)                        | carnet, dialogues                           |
| 2    | **Les correspondances**: le tramway et ses rendez-vous | se retrouver à distance, filature                | faible à moyen (un horaire, deux lignes, des événements de calendrier) | horloge, zones d'un seul lieu (ADR 0022)    |
| 3    | **Midi pile**: le service du midi à la brasserie       | un coup de feu à deux postes, drôle, immédiat    | faible (réutilise cuisine et déplacements)                             | cuisine (`cuisine.md`), commerces           |
| 4    | **La Vitrine**: relancer un commerce en déclin         | un petit commerce qui grossit, déco utile        | moyen (réutilise mode déco, vente, passants composés)                  | mode déco, passants composés                |
| 5    | **Le Poste**: la radio en direct à deux                | une émission lue à deux, voix et bruitages       | moyen à élevé (rail de repères à reprendre avant prototype)            | musique à deux (Aubrune), dialogues à choix |
| 6    | **La Tournée**: le triporteur et les journaux          | conduite et lancer à deux sur un seul véhicule   | élevé, **à repenser** (vues, cibles)                                   | brique « véhicule » (draisine d'Aubrune)    |

### Ordre de production recommandé

1. **Les Rapprochements**: c'est le cœur de l'histoire (le bureau 512, le registre, le comptable). Aucun jeu de physique, une interface de papiers et une logique de données: peu de risque, grande singularité. Sans elle, la suite principale perd son identité.
2. **Les correspondances**: elles font de la ville un réseau et servent partout (rendez-vous, filature, alibis, trajets). Peu de code (un horaire et des événements), et la sensation « on est séparés, on se parle » est tout de suite là. Deux points sont tranchés ici: Hautefonte est un seul lieu dont les quartiers sont des zones (ADR 0022), et sauter un voyage raccourcit la scène sans changer l'heure d'arrivée (section 4).
3. **Midi pile**: la moins risquée, déjà presque écrite (réutilise la cuisine, la fiche d'un client, le comptoir). Elle sert de tutoriel de poste à deux dès l'acte 1.
4. **La Vitrine**: après correction, le second joueur a son poste (le fournisseur) et ses coups de feu ne chevauchent plus Midi pile. Elle porte la deuxième grande suite (le Bazar Pivoine), le repeuplement exigé par le cahier (« la clientèle du commerce aidé grossit »), et c'est un gabarit réutilisable (une auberge à Combe-Veilleuse).

**À garder pour après, en prototype séparé:** le Poste (le rail est à reprendre avant prototype) et la Tournée (« à repenser »). Leurs étapes dans l'histoire ont une version « scène » (fichier 05).

### Pistes écartées, et pourquoi

| Piste                                                        | Décision                         | Raison                                                                                            |
| ------------------------------------------------------------ | -------------------------------- | ------------------------------------------------------------------------------------------------- |
| Conduire le tramway (simulation)                             | écartée                          | ennuyeuse à répétition; on garde la **ligne** comme réseau et la **conductrice** comme personnage |
| Écluses du canal à manœuvrer à deux                          | écartée                          | trop proche des leviers à étiquettes de l'acte 2 d'Aubrune: même sensation                        |
| Marchandage aux Puces (proposer un prix)                     | écartée                          | contredit la règle « prix fixes par commerçant » (R34) et alourdit l'économie                     |
| Gérer un grand magasin (stocks, salaires)                    | écartée                          | de la gestion pure; on lui préfère la Vitrine, qui parle à tout le monde                          |
| Course de tramways contre la montre                          | écartée                          | pas de risque de renversement, pas d'intérêt: le tramway sert à se retrouver, pas à gagner        |
| Enquête policière à base d'interrogatoires à choix multiples | intégrée dans les Rapprochements | un interrogatoire seul est une conversation; croisé à des papiers, il devient un jeu              |

## 3. Midi pile: le service du midi

**Intention.** Sentir en quatre minutes la joie d'un coup de feu: les tickets arrivent, les assiettes sortent, les clients s'impatientent poliment. Montrer ce que deux postes séparés par un passe-plat font à une conversation.

**Lieu et moment.** Brasserie du Terminus (Gare), tous les jours de 12 h à 14 h; une « partie » dure 2 heures de jeu = 4 minutes 10 réelles. On peut en faire une par jour ou deux (le second service, le soir, de 19 h à 21 h, en semaine seulement).

**Règles pas à pas.**

1. À l'ouverture, Léonce donne l'**ardoise du jour**: 3 plats parmi les recettes que le duo connaît (au moins 2 simples, 1 plat « brasserie »), plus un plat imposé.
2. 10 à 24 clients arrivent par vagues, assis à 8 tables. Chaque client est un **type** (un pressé, un gourmand, une dame au chapeau, deux amoureux, un critique, un enfant): il a une patience de 30 à 60 secondes réelles (le service entier dure 4 min 10 réelles) et un tic (une réplique).
3. **Poste Salle** (Z Q S D pour se déplacer, Espace pour prendre une commande ou servir une table): il voit les clients, leur humeur (onomatopée au-dessus de la tête), leur table, leur plat quand il est servi, mais la commande n'apparaît que comme une **vignette** (« un poisson, sans citron, pour la dame au chapeau »), qui correspond au ticket de la Cuisine (« Sandre meunière, sans citron »).
4. **Poste Cuisine** (Z Q S D pour se déplacer entre le gril, la plonge et le plan de travail, Espace pour agir): il voit les **tickets** (le texte exact: « Sandre meunière, sans citron »), le temps de cuisson, les assiettes prêtes, mais pas les tables ni les clients. Chaque plat utilise un geste de cuisine (couper en rythme, retourner à l'heure, dresser, voir `cuisine.md`) réduit à 3 à 6 secondes.
5. Le **passe-plat** relie les deux: le cuisinier pose l'assiette (« ticket 5 prêt ! », cloche), le serveur la prend à l'appui d'Espace. Les numéros de ticket et les numéros de table sont différents: il faut se les dire (« le 5 c'est la dame au chapeau, table des fenêtres »). La Salle ne voit une assiette au passe que par son numéro seul (« 5 »), jamais son contenu: elle l'attribue à une table en écoutant la Cuisine.
   **Se parler sert à décider** (décision du 2026-12-29): les numéros sont tirés sans remise dans un paquet mélangé, sans ceux des tables, donc ils ne disent rien de l'ordre des commandes. Dès une étoile, la Cuisine **choisit** le ticket qu'elle cuit et la Salle **choisit** l'assiette qu'elle prend (flèches gauche et droite; le plus ancien par défaut). La relance depuis une table est un rappel visuel: elle ne fait rien passer devant. L'assiette d'un client parti est barrée chez les deux, passe derrière les autres et se retire.
6. **Échange de postes**: au crochet à tabliers, Espace pour passer sa casquette; l'autre joueur doit le faire aussi dans les 5 secondes, les deux changent ensemble; sans réponse dans les 5 secondes, l'échange est annulé et chacun garde son poste. Aucun coup de feu de la Vitrine ne tombe sur ce créneau (voir section 5).
7. Fin à 14 h: Léonce compte les **pourboires** (0,20 à 1 € par table servie, plus un petit bonus par tranche de 5 clients sans attente). Un client parti sans manger ne rapporte rien et n'est pas puni; une assiette froide est un pourboire réduit, jamais une amende.

**Touches.** Z Q S D, Espace, Maj pour courir (endurance), flèches gauche et droite pour choisir (ticket, assiette, étoile à jouer), X pour lâcher ce qu'on porte. Souris: aucune.

**Ce que fait chaque joueur.** L'un voit les gens, l'autre voit les papiers; le plaisir est dans « le 5 ! », « attends, il n'a pas dit sans citron ! ». On s'échange les postes à mi-service.

**Durée.** 4 min 10 par service.

**Progression sur 15 heures.**

| Moment                             | Étoiles de service | Nouveautés                                                 |
| ---------------------------------- | ------------------ | ---------------------------------------------------------- |
| Acte 1 (visa de Léonce)            | 1                  | 8 clients, 3 plats, aucun client difficile                 |
| Après Aubier (acte 2)              | 2                  | 12 clients, 4 types de clients, la dame au chapeau         |
| Après la première suite secondaire | 3                  | 20 clients, le critique de la Gazette, plat imposé         |
| Pendant la suite                   | 4 à 5              | 24 clients, service du soir, « soirée spéciale » aux fêtes |

_En jeu depuis le 2026-12-28 (mesures: `src/simulation/service/README.md`):_ une étoile s'ouvre au nombre de services **réussis** (75 % des clients servis): 2, 4, 7 puis 11, tant que l'acte 2 et la première suite secondaire ne sont pas en données; leurs faits s'ajouteront à la condition. Quatre types à deux étoiles (gourmand, dame au chapeau, enfant, amoureux), six à partir de trois (critique et pressé). À trois étoiles, 16 clients au lieu des 20 du tableau: à 20, un duo débutant n'y réussissait jamais. À deux étoiles, cinq assiettes propres au départ au lieu de quatre (décision du 2026-12-29): la cuisine d'un duo lent en manquait. Sur 28 graines, il sert au pire 11 clients sur 14 (9 avant), 92,9 % en moyenne (91,3 % avant), et réussit 28 services sur 28 (26 avant). À quatre, 20 au lieu de 24, et 21 à cinq: les joueurs notent et débarrassent eux-mêmes. Cinq étoiles se distinguent par l'ouverture (cinq clients d'un coup) et par des plats plus longs à cuire (6,5 s au lieu de 4): c'est la carte du grand jour, Léonce l'annonce et l'ardoise le rappelle aux deux postes: un duo rodé y réussit trois services sur quatre, un duo lent un sur quatre.

_Douze clients à deux étoiles, au lieu de quatorze (décision du 2026-12-30):_ deux étoiles était plus dur que trois pour un duo ordinaire; l'ordre des étoiles est rétabli et un duo rapide n'attend toujours jamais. Mesures: `src/simulation/service/README.md`.

_Étoile gagnée, étoile jouée (décision du 2026-12-29):_ une étoile ouverte est acquise à vie. L'étoile jouée se choisit au crochet parmi celles ouvertes; par défaut, la dernière réussie plus une. Après deux services ratés de suite, Léonce propose de lui-même une étoile de moins. Une étoile se gagne en réussissant celle d'en dessous à son niveau: 2 services réussis à une étoile, puis 2 à deux, 3 à trois et 4 à quatre. Rejouer plus bas entraîne, et ne débloque rien.

_Rien pour rien (décision du 2026-12-29):_ une serviette pliée fait dresser la table plus vite, puis fait patienter qui a commandé. La dernière demi-minute, on range: chaque table remise en état et chaque assiette lavée rapporte 0,05 €. À quatre et cinq étoiles, les serveurs de trop sont un filet: ils ne notent que la commande d'un client à bout de patience, une à la fois.

_Pourquoi changer de poste (décision du 2026-12-29):_ Léonce le propose dix secondes, puis un simple signe reste au crochet. Nouvelle équipe: ceux qui attendent regagnent 5 s de patience, et 0,50 € de prime « à quatre mains » si chacun a servi et envoyé une assiette. À une étoile, il le propose à 40 % du service, pour laisser des clients au second serveur.

_Ne jamais punir une règle qu'on n'a pas dite (décision du 2026-12-29):_ la garniture manquante s'affiche avec l'assiette en main; X dit ce qu'il jette et n'est jamais la seule issue; sortir de la salle affiche un compte à rebours chez les deux. Le critique vient une fois par service, et son avis s'imprime même s'il part sans manger.

_Carte de fin (décision du 2026-12-29):_ elle dit si le service est réussi, le seuil, combien attendaient encore à la fermeture, les services réussis qui manquent pour l'étoile suivante, et à chacun une ligne sur ce qu'il a bien fait. « Votre meilleur service » seulement s'il est réussi, sinon « Record de pourboires ».

_Horaires:_ service du soir et soirée spéciale (le 14 de chaque saison, 19 h à 21 h, toast de Léonce) à partir de quatre étoiles.

**Récompenses.** Pourboires (6 à 14 € par service pour un duo), les 2 recettes de brasserie de Léonce (sandre meunière et croque du Terminus, 08 section 3.5), tablier de brasserie (tenue), amitié de Léonce.

**Ce qui est drôle.** Les types de clients ont des tics écrits (le critique note tout sur une serviette; un enfant commande « la même chose que la dame, mais sans la dame »); Léonce hurle les ordres en vieux français de cuisine; une assiette oubliée sous la cloche sort deux services plus tard, à un client qui n'a rien commandé et qui la mange quand même; le tablier est trop grand pour l'un des deux.

**Aide.** Patience des clients +25 % ou +50 % (état partagé: le réglage le plus haut des deux joueurs).

**Briques de données.**

- `service` (lieu, créneau, ardoise de base, nombre de tables, plafond de clients, pourboire par table).
- `client-type` (nom, patience, tic, plats aimés, plats détestés, réplique d'arrivée, réplique de départ).
- `plat` (existant: recette de cuisine, version « service »: durée du geste).
- Ajouter un client: une fiche `client-type` de 8 champs. Ajouter un plat à l'ardoise: une fiche recette marquée `service: true`.

## 4. Les correspondances: le tramway et ses rendez-vous

**Intention.** Faire de la ville un réseau où l'on est séparés par des minutes et réunis par la parole. Ce n'est pas un jeu de conduite: les joueurs sont des voyageurs. Les rendez-vous et les filatures sont des énigmes d'horaires.

**Le réseau** (détails au fichier 03): une ligne circulaire à sens unique, **la Ceinture** (ligne A: Gare, Quais, Arcades, Hauteurs, Gare), et une ligne droite **la Rapide** (ligne B: Gare et Arcades, dans les deux sens). Quatre arrêts principaux, un seul sens sur la Ceinture: aller de la Gare aux Hauteurs prend 30 minutes par la Ceinture, 21 en changeant aux Arcades (8 de Rapide, 3 de correspondance, 10 de Ceinture), hors attente; revenir des Hauteurs à la Gare prend 10 minutes. Ce sens unique rend les correspondances intéressantes. Hautefonte est un seul lieu dont les quartiers sont des zones (ADR 0022): le tram relie des zones, il ne charge pas des lieux séparés. La grille complète (départs, correspondance, rame supprimée) est au fichier 03, section 3.

**Règles pas à pas.**

1. Chaque arrêt a un **panneau d'horaire** lu au monde (Espace) et un **Indicateur** dans le carnet (page de l'onglet « Carte »): le prochain tramway de chaque ligne, avec l'heure exacte (Ceinture: départs de la Gare à h 00, h 12, h 24, h 36 et h 48 de 6 h à 22 h, puis une dernière rame à 23 h; Rapide: départs de la Gare et des Arcades à h 00, h 20 et h 40 de 6 h à 22 h, derniers départs à 21 h 40; correspondance minimale de 3 minutes aux Arcades), et la ligne imprimée au bas de la page (règle 6).
2. On monte en appuyant sur Espace devant la portière quand le tram est à quai; le **ticket** (0,50 €, ou gratuit avec le badge de service à partir de `visas-complets`) est poinçonné par la conductrice. On descend à l'arrêt de son choix (une courte scène de 15 à 25 secondes, pendant laquelle les deux joueurs peuvent parler avec les voyageurs et la conductrice, ou rester à regarder la ville défiler par les vitres).
3. Le trajet coûte du **temps de jeu**: 10 minutes par arrêt sur la Ceinture, 8 minutes sur la Rapide, plus l'attente à l'arrêt. Une horloge, jamais deux.
4. **Les rendez-vous** (type `rendez-vous`): un habitant a besoin que deux personnes soient à deux endroits en même temps. Chaque joueur reçoit sa **moitié de l'énoncé** (une note manuscrite avec ses contraintes: « tu ne dois pas être vu avant 15 h 20 », « le 7 est en retard le jeudi »). Il faut se les dire, composer un trajet, puis chacun prend son tram. On vérifie au moment où les deux sont à leur place, avec une tolérance d'une minute de jeu avant ou après l'heure dite; en retard, le rendez-vous est reporté (« demain, même heure ») et rien n'est perdu.
5. **Les filatures** (type `filature`): un suspect suit un itinéraire fixe; chaque arrêt a une **fenêtre d'observation** (on voit celui qui monte ou descend si on est sur le quai ou dans le tram qui passe). Un joueur est dans le tram, l'autre guette à un arrêt: ils déduisent où va le suspect avant qu'il y arrive. Aucun échec: le suspect part, on reprend sa trace à l'arrêt suivant (un indice de moins sur la photo). Une filature rapporte une conclusion au carnet (où va le suspect et à quelle heure): complète si les deux arrêts clés sont observés, partielle sinon, auquel cas la filature se rejoue.
6. **Alibis**: un suspect dit « j'ai pris la Ceinture de 21 h 12 » et les joueurs vérifient dans l'Indicateur si c'est possible (en petit, au bas de la page, sans jour de semaine: « La Ceinture de 21 h 12 est supprimée jusqu'à nouvel ordre (le pont tournant s'ouvre à 21 h 20 pour la péniche de nuit). »).

**Touches.** Z Q S D pour marcher, Espace pour monter, descendre, lire un panneau, G (coup d'œil) pour voir « le prochain tram » en flèche, C pour l'Indicateur. Souris: clic sur les arrêts de la page de carte pour choisir sa destination.

**Ce que fait chaque joueur.** Chacun a son trajet et sa moitié de consigne; l'un est souvent en retard sur l'autre, ils comparent leurs montres en riant.

**Durée.** Un trajet: 15 à 25 secondes réelles plus l'attente. Un rendez-vous: 6 à 10 minutes. Une filature: 10 à 15 minutes. Sauter la scène d'un voyage la raccourcit seulement: il n'y a qu'une horloge, donc le joueur arrive à l'heure réelle d'arrivée du trajet, et les rendez-vous et les alibis tiennent (la scène du tram est une option de charme, jamais obligatoire).

**Progression sur 15 heures.**

| Moment                             | Ce qui s'ouvre                                                                                                            |
| ---------------------------------- | ------------------------------------------------------------------------------------------------------------------------- |
| Acte 1 (étape `kiosque`)           | la Ceinture, payante (0,50 €)                                                                                             |
| Acte 1 (visa des Bains)            | le premier rendez-vous: ramener Isma du dépôt des trams aux Bains avant midi                                              |
| Fin de l'acte 1 (`visas-complets`) | la Rapide, le badge de service gratuit                                                                                    |
| Acte 2 (les alibis)                | la première filature, l'Indicateur complet                                                                                |
| Acte 3                             | les « rendez-vous doubles » (un lieu par joueur, à la même heure: Casimir reçoit à 11 h et Hector tire la Gazette à 11 h) |
| Suites secondaires                 | filatures de l'inspectrice, rendez-vous du Bazar et du cabaret                                                            |

**Récompenses.** Collection de **tickets** (10 tickets d'époque pour la collection « cartes postales et photos »: l'Indicateur de 1951, le ticket du premier tram, etc.), casquette de conductrice (tenue), amitié de Jo et d'Isma, le record d'Isma (chaque trajet sans attente est noté dans un petit carnet).

**Ce qui est drôle.** Jo annonce les arrêts avec une petite phrase différente chaque fois; Isma sait que « le 7 est en retard le jeudi » et le jeudi le 7 est en retard, l'annonce dit « le 7 est en retard, conformément à ce qu'Isma avait prévu »; les voyageurs commentent la dernière affaire de l'inspectrice; une correspondance manquée de justesse fait applaudir tout le tram.

**Aide.** Les attentes aux arrêts sont réduites de 25 % ou 50 % pour les rendez-vous seulement (jamais les horaires lus); état partagé: le réglage le plus haut des deux joueurs.

**Briques de données.**

- `ligne-de-tram` (id, arrêts dans l'ordre, sens, durées entre arrêts, fréquence, plage horaire).
- `arret` (id, quartier, repère dans le lieu, panneau d'horaire).
- `rendez-vous` (id, lieux A et B, heure, consigne du joueur 1, consigne du joueur 2, condition de réussite, fait écrit).
- `filature` (id, suspect, itinéraire (liste arrêt et heure), fenêtres d'observation, indices à chaque arrêt).
- Ajouter un rendez-vous: une fiche de 10 champs, sans toucher au moteur.

## 5. La Vitrine: relancer un commerce en déclin

**Intention.** Voir un petit magasin fatigué se remettre à vivre sous ses mains: la vitrine qu'on refait, la file qui s'allonge, le bouche-à-oreille qui se propage. C'est le repeuplement du lieu (cahier 4.9: « la clientèle du commerce aidé grossit »).

**Le commerce** possède cinq mesures: la **Vitrine** (thème, couleurs, propreté), les **Rayons** (ce qu'on y trouve), l'**Accueil** (conseil au comptoir), la **Rumeur** (bouche-à-oreille) et les **Étoiles** (1 à 5) qui en découlent. Les étoiles ne baissent jamais.

**Règles pas à pas.**

1. **Le matin** (au plus 3 minutes réelles, avant l'ouverture à 9 h), deux postes. Le **compositeur** compose la vitrine à la souris dans une vue du dessus limitée à la vitrine (cadre de 2 m sur 1,5 m): il pose sur des gradins les articles qu'on lui passe, un fond de couleur, une affichette. Le **fournisseur** voit le stock des rayons et de la réserve (articles, quantités, objets du sac) et les **envies du jour** (3 à 5 étiquettes que la rue cherche aujourd'hui); il passe les articles au compositeur (Espace), qui ne voit que le nom de ce qu'on lui passe: il faut se dire « je te passe le canard ? ». Le thème choisi (« Rentrée », « Voyage », « Fête », « Cadeau ») donne un bonus de passage à certains passants.
2. **La journée** (de 9 h à 18 h): des **passants composés** (type de passant, une envie en une ligne) défilent devant la vitrine, 5 à 60 par jour selon les étoiles. Un passant s'arrête si la vitrine montre un article qui répond à son **envie** (une étiquette: « cadeau », « utile », « curieux », « enfant », « fête »). Un passant arrêté entre ou passe.
3. **Deux coups de feu par jour** (10 h 30 et 16 h, jamais à 12 h où la brasserie fait son service, 90 secondes réelles chacun, 4 à 8 clients chacun): quand une cloche sonne, les joueurs passent derrière le comptoir. L'un fait l'**accueil**: il parle aux clients (Espace), voit l'envie (« un cadeau pour mon beau-frère qui a tout, sauf de l'humour ») et propose un article parmi trois. L'autre est à la **réserve** (Z Q S D, Espace): il voit les étiquettes des articles en rayon (il sait ce qui existe) mais pas le client; il rapporte l'article demandé et fait le paquet. Il faut dire « un cadeau humoristique ? j'ai le canard à roulettes ».
4. Un client satisfait donne un **point de rumeur**. Les points de rumeur atteignent des **relais** (8 habitants du quartier), qui racontent à d'autres: le lendemain, la file grandit. Un client mal conseillé repart sans amertume; aucun point n'est retiré.
5. À chaque étoile: de nouveaux thèmes de vitrine, de nouveaux rayons (papeterie, jouets, parapluies), une personne de plus en boutique (l'apprentie Philomène, qui tient le comptoir quand les joueurs n'y sont pas et gagne un peu moins).
6. Un duo qui n'est pas là le jour: le magasin tourne seul, avec des gains à 60 %, jamais de perte.
7. **Hors coup de feu**, la **caisse automatique** vend à 60 % des gains: personne n'a besoin d'être au comptoir avant l'arrivée de Philomène. Si un seul joueur est présent au coup de feu, Odile tient l'autre poste, à 60 %.

**Touches.** Z Q S D, Espace; la composition de vitrine se fait à la souris (comme le mode déco, B pour entrer et sortir du cadre) et **aussi au clavier** (Tab pour choisir un article, Z Q S D pour le déplacer par pas de 10 cm, E pour le tourner, Entrée pour le poser).

**Ce que fait chaque joueur.** Le matin, l'un compose et l'autre fournit; au coup de feu, l'un accueille et l'autre prépare et emballe. Ils échangent leurs postes à chaque coup de feu; personne n'attend jamais l'autre sans rien à faire.

**Durée.** 3 minutes le matin, 90 secondes par coup de feu: 6 minutes par jour de boutique.

**Progression sur 15 heures.**

| Étoiles | Rumeur cumulée pour l'atteindre | Passants par jour | Ce qui s'ouvre                                           |
| ------- | ------------------------------- | ----------------- | -------------------------------------------------------- |
| 1       | 0                               | 5                 | la vitrine nettoyée, un thème                            |
| 2       | 10                              | 12                | 2 thèmes, rayon papeterie (fournisseur trouvé)           |
| 3       | 30                              | 22                | rayon jouets, Philomène au comptoir                      |
| 4       | 70                              | 38                | rayon parapluies et curiosités, affichette personnalisée |
| 5       | 130                             | 60                | file dehors, la grande braderie du Bazar (fête)          |

Seuils de rumeur: un client satisfait donne 1 point, soit environ 9 points par jour (12 clients, trois quarts de satisfaits): la 3e étoile vient en 3 à 4 jours de boutique, la 5e en 14. Ordre de grandeur à vérifier par simulation avant prototype.

Les 4e et 5e étoiles se gagnent dans un deuxième commerce en déclin (l'atelier de passementerie, rouvert par la suite 1); ses seuils sont à écrire.

**Récompenses.** Part des ventes (15 % versés au coffre commun, jamais plus de 40 € par jour), meubles de la série du Bazar, clientèle visible dans le quartier (c'est le repeuplement), amitié d'Odile, de Philibert et de Philomène.

**Ce qui est drôle.** Les envies sont des phrases (« un cadeau pour ma tante qui n'aime que les chats, mais pas ceux en peluche »); le canard à roulettes devient un objet culte; la vitrine « Voyage » avec un seul valise et douze cartes postales fait pleurer une dame qui rentre acheter un timbre; Odile commente chaque thème en parlant de son père.

**Aide.** Les envies sont indiquées par une icône discrète, ou un des trois articles proposés est déjà surligné (25 %, 50 %).

**Briques de données.**

- `commerce-en-declin` (id, lieu, fiche de départ, seuils d'étoiles, déblocages par étoile).
- `theme-de-vitrine` (nom, étiquettes favorisées, texte d'affichette, condition d'ouverture).
- `article` (existant, plus des `etiquettes`: cadeau, utile, curieux, enfant, fête).
- `passant-type` (envies, phrase d'envie, phrase de départ).
- `relais` (habitant, point de rumeur nécessaire, ce qu'il raconte).
- Réutilisable: une auberge à Combe-Veilleuse est le même schéma.

## 6. Les Rapprochements: l'enquête dans les archives

**Intention.** Le plaisir d'avoir « compris » en croisant deux papiers. À deux, c'est une conversation: chacun lit des documents que l'autre n'a pas, et l'enquête avance à la voix.

**Lieu.** Salle de lecture des Archives (sous-sol du siège): deux **pupitres** dans deux salles voisines, reliés par un **tube pneumatique**. Une autre version, plus légère, existe partout ailleurs (la table de la cuisine, le bureau de l'inspectrice, le comptoir de Nanou): la mécanique est dans le carnet.

**Les objets du jeu.**

- Un **document** a un titre, une date, 3 à 8 lignes de texte et 2 à 6 **champs soulignés** (un nom, une date, un numéro, un tampon, une écriture, une adresse, un montant, une heure).
- Un **rapprochement** relie deux champs de deux documents: _concorde_ (même valeur), _contredit_ (valeurs incompatibles) ou _manque_ (l'un cite ce que l'autre ne contient pas).
- Une **affaire** est une question (« Qui avait la clé 17 ? ») dont la réponse demande de 2 à 6 rapprochements; quand elle est complète, une conclusion s'écrit au carnet (un fait de l'histoire) et le **Tableau** (un mur de papiers reliés par des ficelles, la page « Enquête » du carnet) l'affiche.

**Règles pas à pas.**

1. Chaque joueur a **un pupitre** et reçoit des documents (ceux de son dossier de lecture). Il voit les siens en entier, pas ceux de l'autre.
2. Il lit un document (Espace), en choisit un **champ** (Z et S pour descendre, Q et D pour passer d'un champ à l'autre, Espace pour le sélectionner). La **loupe** (touche E) grossit un détail: un tampon, la forme d'une lettre.
3. Il dit à l'autre ce qu'il voit (« chez moi, le tampon est du 14 mars »). L'autre cherche sur ses documents.
4. Quand les deux ont **sélectionné un champ**, chacun voit que l'autre a sélectionné (un voyant sur son pupitre), jamais quoi. Chacun appuie sur Entrée: le premier met son pupitre en attente; le second **nomme la relation** (Q concorde, S contredit, D manque) à voix haute et à l'écran, et le jeu compare. Un rapprochement « manque » se valide par un champ contre un document entier (l'un sélectionne un champ, l'autre le titre de son document avec Tab). Si les deux champs sont liés et la relation nommée est la bonne, un trait relie les documents sur le Tableau (« Rapprochement établi: la signature de la fiche de paie est de la même main que la lettre d'embauche »). Sinon (champs sans lien ou relation fausse), une marginale de l'archiviste commente, drôle et sans punition (« Rien à signaler. Tentative louable. »). Aucun essai ne se compte.
5. Un document marqué **consultation sur place** ne quitte pas son pupitre. Les autres peuvent être envoyés dans le tube (Espace sur le tube, 8 secondes de trajet): l'autre le voit alors en entier. Chaque pupitre ne tient que **deux documents** à la fois: il faut en rendre pour en recevoir.
6. Quand une affaire est complète, la conclusion s'affiche; le dossier suivant arrive par le tube.
7. Des **documents trompeurs** existent (une fausse date, une signature imitée): un rapprochement « contredit » les démasque; l'enquête est plus drôle quand on se fait avoir une fois.

**Touches.** Z Q S D (déplacer la sélection), Espace (lire, sélectionner, envoyer), E (loupe), Entrée (valider un rapprochement, puis Q, S ou D pour nommer la relation), Tab (sélectionner un document entier), Retour arrière (poser un document), C (carnet, onglet « Enquête »). Souris: cliquer un champ, glisser un document dans le tube.

**Ce que fait chaque joueur.** Chacun lit; ni l'un ni l'autre ne peut résoudre seul sans se parler. Les rôles s'échangent librement (au tube). Seul, le joueur passe d'un pupitre à l'autre par le couloir (20 secondes de jeu) et lit les deux dossiers à tour de rôle.

**L'audience (étape `conseil`, acte 5).** Chaque manche du conseil est un rapprochement entre une pièce de chacun (règle 4), joué à voix haute devant le conseil: chacun lit sa pièce, le second nomme la relation. Une manche manquée se rejoue aussitôt (aucun essai ne compte) et l'aide du pupitre s'applique. Le dossier de {joueur}: registre D15 (p. 211), photo D18, lettre de réouverture. Le dossier de {moitié}: procès-verbaux D16, cartes poinçonnées et Indicateur D17, lettre de gratification.

| Manche | Pièce de {joueur}     | Pièce de {moitié}                           |
| ------ | --------------------- | ------------------------------------------- |
| 1      | D15, registre         | D16, procès-verbaux                         |
| 2      | D18, photo            | D17, cartes et Indicateur (l'heure, 5 h 12) |
| 3      | lettre de réouverture | lettre de gratification                     |

Le conseil se tient le lendemain du dépôt, à 10 h (le lundi si le lendemain est un dimanche); la répétition peut se jouer le matin du conseil, avant la séance. Variante scène: les trois manches deviennent trois répliques à choix où chacun cite la pièce de son dossier.

**Durée.** Une affaire: 8 à 15 minutes.

**Progression sur 15 heures.**

| Moment                 | Documents et nouveautés                                                                                                             |
| ---------------------- | ----------------------------------------------------------------------------------------------------------------------------------- |
| Acte 1 (fiche de paie) | 2 documents, 1 rapprochement (tutoriel sur la table de la cuisine)                                                                  |
| Acte 2                 | 12 documents, tube pneumatique, loupe, 3 affaires (la salle, les clés, les alibis)                                                  |
| Acte 3                 | l'annonce et l'ordre d'insertion; le défaut du « e »; la mesure des fenêtres (mesure à deux dans l'immeuble, plans comme documents) |
| Acte 4                 | l'affaire « le comptable »: le registre et les procès-verbaux de 1987                                                               |
| Acte 5                 | le conseil: trois manches de rapprochement en **audience** (règle ci-dessus)                                                        |
| Suites secondaires     | les trois enquêtes de l'inspectrice                                                                                                 |

**Récompenses.** La loupe (objet de l'enquêteur), la carte de consultant de l'inspectrice, des tampons d'Aubier sur les cartes postales (08, 3.6), l'amitié de Corbière et d'Aubier, des marginales à lire, des conclusions qui changent le monde (un bureau se rouvre, un habitant avoue).

**Ce qui est drôle.** Les marginales de Corbière (« Le service des cotes regrette de ne plus avoir de cotes »), les fiches d'un autre siècle, les erreurs sérieuses (un mot de passe écrit sur la couverture), l'inspectrice qui note « tentative louable » même quand on réussit.

**Aide.** Les champs liés clignotent doucement après 20 secondes d'hésitation (25 %), ou un indice écrit s'affiche dans le carnet (50 %).

**Briques de données.**

- `document` (id, titre, date, lignes, `champs`: liste de {nom, type, valeur, texte souligné}, `sur-place`, `trompeur`).
- `rapprochement` (document A, champ A, document B, champ B, relation, fait écrit, texte du trait, marginale).
- `affaire` (question, rapprochements nécessaires, conclusion, fait, dossier suivant).
- `pupitre` (salle, capacité de 2, documents du dossier de lecture).
- Ajouter une affaire: 3 fiches `document` et 2 fiches `rapprochement`, un `affaire`; aucun code.

## 7. Le Poste: la radio en direct

**Intention.** Faire de l'ambiance sonore un jeu: l'un parle, l'autre fait le bruit des pas, de la porte, de l'orage, et il faut que les deux tiennent le même fil. Faire des deux joueurs la **voix de Hautefonte**.

**Lieu.** Studio de Radio Hautefonte, Tour hertzienne (Hauteurs): un studio avec micro, une régie avec ses touches de bruitages, un écran de script.

**Règles pas à pas.**

1. Une **émission** a un script de 12 à 30 répliques, des **repères sonores** attachés aux répliques (une porte, des pas, de la pluie, un orgue, un rire, un coup de gong), et des **choix de ton** à quelques répliques (joyeux, grave, mystérieux). Une émission compte au plus **quatre repères différents** (une touche chacun).
2. **Au micro** (Espace pour lire la réplique et avancer, Z pour revenir à la précédente): le joueur voit le texte et choisit le ton (Q, S ou D) seulement quand le choix est affiché. La réplique passe quand il appuie sur Espace: c'est lui qui donne le tempo.
3. **À la régie** (Q, S, D, F: une touche par repère): le joueur ne voit que **le prochain repère** (une icône: porte, pas, orage, orgue, rire, et sa touche), sans minutage. Le rail ne défile jamais tout seul et s'arrête quand le lecteur s'arrête. Il joue le repère pendant la réplique concernée, qu'il ne voit pas: il doit demander « tu en es où ? » et suivre la voix de l'autre.
4. L'**audience** (5 fenêtres lumineuses sur un petit paysage de ville) s'allume au fil de l'émission selon les tons choisis et les bruitages justes; l'indice d'écoute final donne 1 à 5 plumes. Aucune émission n'échoue: moins de plumes veut dire moins de courrier de remerciement.
5. On peut échanger les postes à la fin de chaque émission.
6. Les **cartes d'intrigue**: avant un feuilleton libre, on tire 3 cartes parmi celles qu'on possède (un lieu, un personnage, une péripétie); le script se compose de fragments liés à chaque carte. Le même épisode ne revient jamais deux fois à l'identique.

**Touches.** Au micro: Espace, Z, Q S D (ton). À la régie: Q S D F. La souris sert à choisir une carte d'intrigue.

**Ce que fait chaque joueur.** Les deux sont obligatoirement actifs, l'un aux mots, l'autre aux sons, et la parole est ce qui les tient ensemble (« attends, il n'est pas encore à la porte »).

**Durée.** Une émission: 3 à 5 minutes.

**Progression sur 15 heures.**

| Moment                             | Émissions                                                        |
| ---------------------------------- | ---------------------------------------------------------------- |
| Acte 1 (visa de Colombe)           | le bulletin météo de 7 h (5 répliques)                           |
| Suite « Le feuilleton de minuit »  | 3 émissions de répétition, le direct de la fin (30 répliques)    |
| Après                              | le journal de 19 h, le jeu radiophonique, 4 feuilletons à cartes |
| Fête d'automne (Salon de la radio) | une émission publique en direct dans la tour                     |

**Récompenses.** Casque de régie (tenue), poste de radio à lampes (meuble), disques (collection des 8 airs), courrier des auditeurs (lettres reçues), amitié de Colombe, la **voix reconnue** (des habitants disent « c'est vous, la voix du feuilleton »).

**Ce qui est drôle.** Les bruitages mal placés (une porte qui claque pendant une déclaration d'amour), les phrases au mauvais ton, le feuilleton où une chaise devient un personnage secondaire; Colombe qui coupe à la pub pour vendre du savon.

**Aide.** Le repère est accepté aussi pendant la réplique suivante (25 %), puis aussi pendant la précédente (50 %); l'aide du poste de la régie suit le réglage le plus haut des deux joueurs (état partagé).

**Sans le Poste** (mécanique non développée, ou un seul joueur): le journal de 19 h, le jeu radiophonique et les feuilletons se jouent en scènes à choix (le joueur seul lit puis pose les repères à tour de rôle). Les Hauteurs gardent le jardin des simples et le pigeonnier de Cyprien, le belvédère, la lecture d'Édith chaque matin. **Jeu radiophonique sans rythme**: un joueur lit une carte d'intrigue, l'autre pose les repères dans l'ordre d'une liste, quand il veut; seul compte qu'ils tombent dans la bonne réplique, sans cadence à tenir.

**Briques de données.**

- `emission` (id, titre, durée visée, répliques avec repères, choix de ton, plumes finales).
- `repere-sonore` (id, touche, son, durée).
- `carte-d-intrigue` (type, nom, fragments de script, condition).
- `public` (5 fenêtres, affinités de ton).

## 8. La Tournée: le triporteur et les journaux (à repenser)

**Intention.** Le seul moment de Hautefonte où l'on va **vite**: un petit véhicule à deux, un pilote qui sent la rue et un lanceur qui lit les adresses. Un geste physique à deux, drôle, immédiat.

**Statut.** Mécanique **à repenser avant tout prototype**: risque technique élevé, et la combinaison rue, abonnés, journaux lancés et obstacles est trop proche d'un jeu d'arcade connu. L'histoire la joue en **variante scène** (étape `tournee`, fichier 05): créneau unique de 6 h à 8 h, départ du garage des triporteurs de l'imprimerie des Quais, chemin de halage, boîte jaune de la place de la Gare à 6 h 55 (parcours lieu par lieu au fichier 03). Hors créneau, Clovis: « Demain, six heures, au garage des triporteurs. » Le texte ci-dessous est la base de la reprise.

**Lieu.** Les rues de la ville (3 parcours de 10 à 14 adresses chacun) partant de l'imprimerie de la Gazette (Quais), le matin de 6 h à 8 h. Le **Circuit des Tanneurs** (course de triporteurs) est le même véhicule sur un parcours fermé, le samedi après-midi.

**Règles pas à pas.**

1. Un **triporteur** a un siège de pilote et une caisse à l'avant où prend place le lanceur.
2. **Pilote** (Z pour pédaler, S pour freiner, Q et D pour diriger, Maj pour l'effort; la vitesse grimpe, l'endurance baisse): il a la **vue de face** (la rue devant le triporteur): obstacles, piétons, passages de tramway; il ne voit ni les adresses ni les cibles.
3. **Lanceur** (Q et D pour viser un côté de la rue, Z et S pour la portée, Espace pour lancer): il a la **vue latérale** (façades et cibles qui défilent sur le côté) et la **feuille de tournée** (l'ordre des adresses). Il ne voit pas les obstacles venant devant.
4. Chaque adresse a une **cible variée** qui demande un lancer différent: fenêtre ouverte (en cloche), main tendue (tendu), pince à linge sur un fil (visée fine), panier descendu au bout d'une corde (attendre qu'il se pose). Le lanceur voit venir la cible et dit « ralentis, fenêtre ouverte à gauche dans deux maisons »; le pilote règle la vitesse et se place. Un lancer réussi donne 0,30 €; un journal dans la fontaine ne rapporte rien, mais fait rire le passant.
5. **Obstacles**: pigeons (il faut ralentir), flaques (la pluie rend les virages glissants), passages de tram (regarder l'horaire), marchands (un coup de sonnette), enfants.
6. Un obstacle touché fait **trébucher** le triporteur pendant 2 secondes: aucun dommage, le lanceur a juste ses journaux dispersés (il en perd 1). Aucune amende.
7. La **Course** (Circuit des Tanneurs): le pédaleur alterne Q et D en rythme (Maj pour le sprint), le barreur dirige (Q et D), freine (S) et sonne (Espace); ils jouent contre le temps de Clovis et de son équipe.
8. **Fin de tournée**: elle s'arrête à la dernière adresse; les journaux restants sont rendus à Clovis sans pénalité.

**Touches.** Pilote: Z, Q, S, D, Maj. Lanceur: Q, D, Z, S, Espace. Souris: le lanceur peut viser à la souris (optionnel). Les deux ont chacun leur clavier: aucun conflit.

**Ce que fait chaque joueur.** Complémentaires et dépendants: l'un guide sans voir le but, l'autre vise sans voir la route.

**Durée.** Une tournée: 4 à 6 minutes. La course: 3 minutes.

**Progression sur 15 heures.**

| Moment                                                      | Parcours                                                                                                 |
| ----------------------------------------------------------- | -------------------------------------------------------------------------------------------------------- |
| Acte 3 (la boîte jaune, `tournee`)                          | variante scène seule (6 adresses jouées en scène)                                                        |
| Suite « Le dernier numéro » (s'ouvre à la fin de `tournee`) | en scène tant que la mécanique repensée n'existe pas; ensuite les 3 tournées et la tournée spéciale      |
| Ensuite                                                     | les circuits du samedi, les livraisons de la brasserie (5 adresses), si la mécanique repensée est livrée |

**Récompenses.** 5 à 9 € par tournée, casquette de porteur (tenue), un triporteur décoratif (meuble), amitié de Clovis, record de course.

**Ce qui est drôle.** Clovis siffle les adresses comme des noms de chiens; un journal qui atterrit toujours chez la même dame; la boîte jaune; une tournée sous la pluie, à deux sur un engin prévu pour un seul et demi.

**Aide.** Les adresses surlignées, le lancer avec une visée plus tolérante (25 %, 50 %), le freinage plus doux (chacun pour son poste).

**Briques de données.**

- `tournee` (id, départ, créneau, parcours, adresses dans l'ordre, obstacles, gain par adresse).
- `adresse` (id, type, quartier, texte, abonné).
- `parcours` (tronçons de rue, sens, obstacles à positions).
- `vehicule` (existant à étendre: triporteur, deux places, vitesse, endurance).

## 9. Ce que ces six mécaniques font ensemble

- Les Rapprochements et les correspondances sont les deux versants de la même idée: se parler pour réunir des informations séparées.
- La Vitrine, Midi pile et la Tournée sont les trois « petits métiers » de la ville: on les fait pour de l'argent et des sourires, dans un ordre libre.
- Le Poste est le moment artistique: la voix, la scène, le public.
- Toutes sont des fiches: **un contenu = une fiche**, comme à Aubrune.

Les étapes de l'histoire qui s'appuient sur chacune sont repérées dans le fichier 05, avec leur variante « scène » (étape faisable sans la mécanique).
