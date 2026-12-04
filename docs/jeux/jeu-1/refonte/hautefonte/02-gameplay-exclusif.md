# Hautefonte: les gameplays exclusifs à la ville

Auteur: game-designer, 2026-12-04. Demande du client: « introduire des gameplays innovants et exclusifs à la zone pour varier le feeling ». Aubrune se joue avec les mains calmes (arroser, pêcher, couper). Hautefonte doit se jouer **avec la parole et l'horloge**: se coordonner, croiser, se retrouver, tenir un rythme à deux.

## 1. Principes communs aux six mécaniques

- **Deux joueurs toujours, jamais un spectateur.** Chaque mécanique donne à chacun un poste actif et une information que l'autre n'a pas; la parole est l'outil. Aucun signal ni émote entre joueurs (R14): on se parle.
- **Un seul des deux présent dans le lieu** (l'autre est ailleurs, en train de pêcher à Aubrune par exemple): le poste vide est tenu par un habitant, plus lentement, avec des gains réduits à 60 %; l'autre peut prendre la place à tout moment (CA-31: tout se fait seul, sauf les trois scènes de dénouement).
- **Jamais d'échec qui coûte un objet rare ou un lieu de l'histoire.** Une mécanique ratée donne moins (pourboire, étoile, indice), jamais rien de perdu (cahier 2.4).
- **Aide réglable** (0, 25, 50 %): elle élargit les fenêtres de temps (rythme de la radio, accueil du coup de feu, freinage du triporteur) et ralentit les clients, jamais plus de 50 %. Chaque mécanique dit ce qu'elle élargit.
- **Déconnexion d'un joueur**: le jeu se met en pause pour l'autre (cahier 4.11), la mécanique reprend à l'état exact.
- **Touches** (cahier 5, lues par `KeyboardEvent.code`): Z, Q, S, D pour se déplacer ou viser, Espace pour l'action, Maj pour l'effort, A et E (ou flèches) pour tourner la caméra, C carnet, G coup d'œil, X ranger, Échap pause. **Tout se joue au clavier**; la souris est un complément (indiqué pour chaque mécanique).
- **Tout est donnée.** Chaque mécanique est un nouveau type de contenu: un schéma, un gabarit commenté, une recette d'ajout de dix lignes, un test « exemplaire factice » (CLAUDE.md, gabarits). Les briques sont nommées en fin de section.
- **Chaque mécanique a une version simple** (une scène ou un dialogue) que la suite principale peut utiliser tant que la mécanique n'est pas développée: aucune étape de l'histoire ne dépend d'une mécanique qui n'existerait pas (fichier 05, section 1).

## 2. Les six mécaniques, de la plus sûre à la plus ambitieuse

| Rang | Mécanique | Ce qu'elle apporte | Risque de développement | Dépend de |
|---|---|---|---|---|
| 1 | **Midi pile**: le service du midi à la brasserie | un coup de feu à deux postes, drôle, immédiat | faible (réutilise cuisine et déplacements) | cuisine (`cuisine.md`), commerces |
| 2 | **Les correspondances**: le tramway et ses rendez-vous | se retrouver à distance, filature | faible à moyen (un horaire, deux lignes, des événements de calendrier) | horloge, lieux chargés par quartier |
| 3 | **La Vitrine**: relancer un commerce en déclin | un petit commerce qui grossit, déco utile | moyen (réutilise mode déco, vente, passants composés) | mode déco, passants composés |
| 4 | **Les Rapprochements**: l'enquête dans les archives | croiser des papiers à deux, le cœur de l'enquête | moyen (interface de documents, aucune physique) | carnet, dialogues |
| 5 | **Le Poste**: la radio en direct à deux | rythme coordonné (voix et bruitages) | moyen à élevé (mini-jeu de rythme à deux, scénario ramifié) | musique à deux (Aubrune), dialogues à choix |
| 6 | **La Tournée**: le triporteur et les journaux | conduite et lancer à deux sur un seul véhicule | élevé (véhicule libre, lancer, obstacles, réseau) | brique « véhicule » (draisine d'Aubrune) |

### Ma recommandation: les trois à faire en premier

1. **Les Rapprochements** (rang 4): c'est le cœur de l'histoire (le bureau 512, le registre, le comptable). Aucun jeu de physique, une interface de papiers et une logique de données: peu de risque, grande singularité. Sans elle, la suite principale perd son identité.
2. **Les correspondances** (rang 2): elles font de la ville un réseau et servent partout (rendez-vous, filature, alibis, trajets). Peu de code (un horaire et des événements), et la sensation « on est séparés, on se parle » est tout de suite là.
3. **La Vitrine** (rang 3): elle porte la deuxième grande suite (le Bazar Pivoine), le repeuplement exigé par le cahier (« la clientèle du commerce aidé grossit »), et c'est un gabarit réutilisable (une auberge à Combe-Veilleuse).

**Quatrième de remplacement, presque gratuite:** Midi pile (réutilise la cuisine, la fiche d'un client, le comptoir). Elle sert de tutoriel de poste à deux dès l'acte 1.

**À garder pour après:** le Poste et la Tournée. Elles sont les plus spectaculaires, mais leurs risques (rythme à deux en réseau, véhicule libre) justifient un prototype séparé. Leurs étapes dans l'histoire ont une version « scène » (fichier 05).

### Pistes écartées, et pourquoi

| Piste | Décision | Raison |
|---|---|---|
| Conduire le tramway (simulation) | écartée | ennuyeuse à répétition; on garde la **ligne** comme réseau et la **conductrice** comme personnage |
| Écluses du canal à manœuvrer à deux | écartée | trop proche des leviers à étiquettes de l'acte 2 d'Aubrune: même sensation |
| Marchandage aux Puces (proposer un prix) | écartée | contredit la règle « prix fixes par commerçant » (R34) et alourdit l'économie |
| Gérer un grand magasin (stocks, salaires) | écartée | de la gestion pure; on lui préfère la Vitrine, qui parle à tout le monde |
| Course de tramways contre la montre | écartée | pas de risque de renversement, pas d'intérêt: le tramway sert à se retrouver, pas à gagner |
| Enquête policière à base d'interrogatoires à choix multiples | intégrée dans les Rapprochements | un interrogatoire seul est une conversation; croisé à des papiers, il devient un jeu |

## 3. Midi pile: le service du midi

**Intention.** Sentir en quatre minutes la joie d'un coup de feu: les tickets arrivent, les assiettes sortent, les clients s'impatientent poliment. Montrer ce que deux postes séparés par un passe-plat font à une conversation.

**Lieu et moment.** Brasserie du Terminus (Gare), tous les jours de 12 h à 14 h; une « partie » dure 2 heures de jeu = 4 minutes 10 réelles. On peut en faire une par jour ou deux (le second service, le soir, de 19 h à 21 h, en semaine seulement).

**Règles pas à pas.**

1. À l'ouverture, Léonce donne l'**ardoise du jour**: 3 plats parmi les recettes que le duo connaît (au moins 2 simples, 1 plat « brasserie »), plus un plat imposé.
2. 10 à 24 clients arrivent par vagues, assis à 8 tables. Chaque client est un **type** (un pressé, un gourmand, une dame au chapeau, deux amoureux, un critique, un enfant): il a une patience (90 à 180 secondes de jeu) et un tic (une réplique).
3. **Poste Salle** (Z Q S D pour se déplacer, Espace pour prendre une commande ou servir une table): il voit les clients, leur humeur (onomatopée au-dessus de la tête), leur table, leur plat quand il est servi, mais la commande n'apparaît que comme une **vignette** (« un poisson, sans sauce, pour la dame au chapeau »).
4. **Poste Cuisine** (Z Q S D pour se déplacer entre le gril, la plonge et le plan de travail, Espace pour agir): il voit les **tickets** (le texte exact: « Sandre meunière, sans citron »), le temps de cuisson, les assiettes prêtes, mais pas les tables ni les clients. Chaque plat utilise un geste de cuisine (couper en rythme, retourner à l'heure, dresser, voir `cuisine.md`) réduit à 3 à 6 secondes.
5. Le **passe-plat** relie les deux: le cuisinier pose l'assiette (« ticket 5 prêt ! », cloche), le serveur la prend à l'appui d'Espace. Les numéros de ticket et les numéros de table sont différents: il faut se les dire (« le 5 c'est la dame au chapeau, table des fenêtres »).
6. **Échange de postes**: au crochet à tabliers, Espace pour passer sa casquette; l'autre joueur doit le faire aussi dans les 5 secondes, les deux changent ensemble.
7. Fin à 14 h: Léonce compte les **pourboires** (0,20 à 1 € par table servie, plus un petit bonus par tranche de 5 clients sans attente). Un client parti sans manger ne rapporte rien et n'est pas puni; une assiette froide est un pourboire réduit, jamais une amende.

**Touches.** Z Q S D, Espace, Maj pour courir (endurance), X pour lâcher ce qu'on porte. Souris: aucune.

**Ce que fait chaque joueur.** L'un voit les gens, l'autre voit les papiers; le plaisir est dans « le 5 ! », « attends, il n'a pas dit sans citron ! ». On s'échange les postes à mi-service.

**Durée.** 4 min 10 par service.

**Progression sur 15 heures.**

| Moment | Étoiles de service | Nouveautés |
|---|---|---|
| Acte 1 (visa de Léonce) | 1 | 8 clients, 3 plats, aucun client difficile |
| Après Aubier (acte 2) | 2 | 14 clients, 4 types de clients, la dame au chapeau |
| Après la première suite secondaire | 3 | 20 clients, le critique de la Gazette, plat imposé |
| Pendant la suite | 4 à 5 | 24 clients, service du soir, « soirée spéciale » aux fêtes |

**Récompenses.** Pourboires (6 à 14 € par service pour un duo), recettes de la brasserie (4 des 14 recettes du lieu, 08 section 5), tablier de brasserie (tenue), amitié de Léonce.

**Ce qui est drôle.** Les types de clients ont des tics écrits (le critique note tout sur une serviette; un enfant commande « la même chose que la dame, mais sans la dame »); Léonce hurle les ordres en vieux français de cuisine; une assiette oubliée sous la cloche sort deux services plus tard, à un client qui n'a rien commandé et qui la mange quand même; le tablier est trop grand pour l'un des deux.

**Aide.** Patience des clients +25 % ou +50 %.

**Briques de données.**
- `service` (lieu, créneau, ardoise de base, nombre de tables, plafond de clients, pourboire par table).
- `client-type` (nom, patience, tic, plats aimés, plats détestés, réplique d'arrivée, réplique de départ).
- `plat` (existant: recette de cuisine, version « service »: durée du geste).
- Ajouter un client: une fiche `client-type` de 8 champs. Ajouter un plat à l'ardoise: une fiche recette marquée `service: true`.

## 4. Les correspondances: le tramway et ses rendez-vous

**Intention.** Faire de la ville un réseau où l'on est séparés par des minutes et réunis par la parole. Ce n'est pas un jeu de conduite: les joueurs sont des voyageurs. Les rendez-vous et les filatures sont des énigmes d'horaires.

**Le réseau** (détails au fichier 03): une ligne circulaire à sens unique, **la Ceinture** (ligne A: Gare, Quais, Arcades, Hauteurs, Gare), et une ligne droite **la Rapide** (ligne B: Gare et Arcades, dans les deux sens). Quatre arrêts principaux, un seul sens sur la Ceinture: aller de la Gare aux Hauteurs prend 30 minutes par la Ceinture, 18 en changeant aux Arcades; revenir des Hauteurs à la Gare prend 10 minutes. Ce sens unique rend les correspondances intéressantes.

**Règles pas à pas.**

1. Chaque arrêt a un **panneau d'horaire** lu au monde (Espace) et un **Indicateur** dans le carnet (page de l'onglet « Carte »): le prochain tramway de chaque ligne, avec l'heure exacte (au moins 12 minutes d'écart sur la Ceinture, 20 sur la Rapide, de 6 h à 22 h; un petit service de nuit de 22 h à 24 h chaque heure).
2. On monte en appuyant sur Espace devant la portière quand le tram est à quai; le **ticket** (0,50 €, ou gratuit avec le badge de service dès l'acte 1) est poinçonné par la conductrice. On descend à l'arrêt de son choix (une courte scène de 15 à 25 secondes, pendant laquelle les deux joueurs peuvent parler avec les voyageurs et la conductrice, ou rester à regarder la ville défiler par les vitres).
3. Le trajet coûte du **temps de jeu**: 10 minutes par arrêt sur la Ceinture, 8 minutes sur la Rapide, plus l'attente à l'arrêt. Une horloge, jamais deux.
4. **Les rendez-vous** (type `rendez-vous`): un habitant a besoin que deux personnes soient à deux endroits en même temps. Chaque joueur reçoit sa **moitié de l'énoncé** (une note manuscrite avec ses contraintes: « tu ne dois pas être vu avant 15 h 20 », « le 7 est en retard le jeudi »). Il faut se les dire, composer un trajet, puis chacun prend son tram. On vérifie au moment où les deux sont à leur place.
5. **Les filatures** (type `filature`): un suspect suit un itinéraire fixe; chaque arrêt a une **fenêtre d'observation** (on voit celui qui monte ou descend si on est sur le quai ou dans le tram qui passe). Un joueur est dans le tram, l'autre guette à un arrêt: ils déduisent où va le suspect avant qu'il y arrive. Aucun échec: le suspect part, on reprend sa trace à l'arrêt suivant (un indice de moins sur la photo).
6. **Alibis**: un suspect dit « j'ai pris la Ceinture de 21 h 12 » et les joueurs vérifient dans l'Indicateur si c'est possible (en petit, au bas de la page: « le mardi, la Ceinture de 21 h 12 ne circule pas »).

**Touches.** Z Q S D pour marcher, Espace pour monter, descendre, lire un panneau, G (coup d'œil) pour voir « le prochain tram » en flèche, C pour l'Indicateur. Souris: clic sur les arrêts de la page de carte pour choisir sa destination.

**Ce que fait chaque joueur.** Chacun a son trajet et sa moitié de consigne; l'un est souvent en retard sur l'autre, ils comparent leurs montres en riant.

**Durée.** Un trajet: 15 à 25 secondes réelles plus l'attente. Un rendez-vous: 6 à 10 minutes. Une filature: 10 à 15 minutes. Les voyages ordinaires peuvent être sautés d'un appui (la scène du tram est une option de charme, jamais obligatoire).

**Progression sur 15 heures.**

| Moment | Ce qui s'ouvre |
|---|---|
| Acte 1 (visa des Bains) | la Ceinture; le premier rendez-vous (Isma au dépôt) |
| Fin de l'acte 1 | la Rapide, le badge de service gratuit |
| Acte 2 (les alibis) | la première filature, l'Indicateur complet |
| Acte 3 | le service de nuit, les « rendez-vous doubles » (trois lieux) |
| Suites secondaires | filatures de l'inspectrice, rendez-vous du Bazar et du cabaret |

**Récompenses.** Collection de **tickets** (10 tickets d'époque pour la collection « cartes postales et photos »: l'Indicateur de 1951, le ticket du premier tram, etc.), casquette de conductrice (tenue), amitié de Jo et d'Isma, le record d'Isma (chaque trajet sans attente est noté dans un petit carnet).

**Ce qui est drôle.** Jo annonce les arrêts avec une petite phrase différente chaque fois; Isma sait que « le 7 est en retard le jeudi » et le jeudi le 7 est en retard, l'annonce dit « le 7 est en retard, conformément à ce qu'Isma avait prévu »; les voyageurs commentent la dernière affaire de l'inspectrice; une correspondance manquée de justesse fait applaudir tout le tram.

**Aide.** Les attentes aux arrêts sont réduites de 25 % ou 50 % pour les rendez-vous seulement (jamais les horaires lus).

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

1. **Le matin** (au plus 3 minutes réelles, avant l'ouverture à 9 h): un des deux compose la vitrine à la souris dans une vue du dessus limitée à la vitrine (cadre de 2 m sur 1,5 m): on pose des articles du magasin (ou des objets du sac) sur des gradins, un fond de couleur, une affichette. Le thème choisi (« Rentrée », « Voyage », « Fête », « Cadeau ») donne un bonus de passage à certains passants.
2. **La journée** (de 9 h à 18 h): des **passants composés** (type de passant, une envie en une ligne) défilent devant la vitrine, 5 à 60 par jour selon les étoiles. Un passant s'arrête si la vitrine montre un article qui répond à son **envie** (une étiquette: « cadeau », « utile », « curieux », « enfant », « fête »). Un passant arrêté entre ou passe.
3. **Deux coups de feu par jour** (12 h et 16 h, 90 secondes réelles chacun): quand une cloche sonne, les joueurs passent derrière le comptoir. L'un fait l'**accueil**: il parle aux clients (Espace), voit l'envie (« un cadeau pour mon beau-frère qui a tout, sauf de l'humour ») et propose un article parmi trois. L'autre est à la **réserve** (Z Q S D, Espace): il voit les étiquettes des articles en rayon (il sait ce qui existe) mais pas le client; il rapporte l'article demandé et fait le paquet. Il faut dire « un cadeau humoristique ? j'ai le canard à roulettes ».
4. Un client satisfait donne un **point de rumeur**. Les points de rumeur atteignent des **relais** (8 habitants du quartier), qui racontent à d'autres: le lendemain, la file grandit. Un client mal conseillé repart sans amertume; aucun point n'est retiré.
5. À chaque étoile: de nouveaux thèmes de vitrine, de nouveaux rayons (papeterie, jouets, parapluies), une personne de plus en boutique (l'apprentie Aglaé, qui tient le comptoir quand les joueurs n'y sont pas et gagne un peu moins).
6. Un duo qui n'est pas là le jour: le magasin tourne seul, avec des gains à 60 %, jamais de perte.

**Touches.** Z Q S D, Espace; la composition de vitrine se fait à la souris (comme le mode déco, B pour entrer et sortir du cadre) et **aussi au clavier** (Tab pour choisir un article, Z Q S D pour le déplacer par pas de 10 cm, E pour le tourner, Entrée pour le poser).

**Ce que fait chaque joueur.** L'un compose et accueille, l'autre prépare et emballe; ils échangent à chaque coup de feu. Une vitrine peut être refaite par les deux en même temps: chacun tient un article.

**Durée.** 3 minutes le matin, 90 secondes par coup de feu: 6 minutes par jour de boutique.

**Progression sur 15 heures.**

| Étoiles | Passants par jour | Ce qui s'ouvre |
|---|---|---|
| 1 | 5 | la vitrine nettoyée, un thème |
| 2 | 12 | 2 thèmes, rayon papeterie (fournisseur trouvé) |
| 3 | 22 | rayon jouets, Aglaé au comptoir |
| 4 | 38 | rayon parapluies et curiosités, affichette personnalisée |
| 5 | 60 | file dehors, la grande braderie du Bazar (fête), mobilier du Bazar en vente à l'étage |

**Récompenses.** Part des ventes (15 % versés au coffre commun, jamais plus de 40 € par jour), meubles de la série du Bazar, clientèle visible dans le quartier (c'est le repeuplement), amitié d'Odile, de Philibert et d'Aglaé.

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
- Un **rapprochement** relie deux champs de deux documents: *concorde* (même valeur), *contredit* (valeurs incompatibles) ou *manque* (l'un cite ce que l'autre ne contient pas).
- Une **affaire** est une question (« Qui avait la clé 17 ? ») dont la réponse demande de 2 à 6 rapprochements; quand elle est complète, une conclusion s'écrit au carnet (un fait de l'histoire) et le **Tableau** (un mur de papiers reliés par des ficelles, la page « Enquête » du carnet) l'affiche.

**Règles pas à pas.**

1. Chaque joueur a **un pupitre** et reçoit des documents (ceux de son dossier de lecture). Il voit les siens en entier, pas ceux de l'autre.
2. Il lit un document (Espace), en choisit un **champ** (Z et S pour descendre, Q et D pour passer d'un champ à l'autre, Espace pour le sélectionner). La **loupe** (touche E) grossit un détail: un tampon, la forme d'une lettre.
3. Il dit à l'autre ce qu'il voit (« chez moi, le tampon est du 14 mars »). L'autre cherche sur ses documents.
4. Quand les deux ont **sélectionné un champ**, chacun appuie sur Entrée: le jeu compare. Si les deux champs sont liés, un trait relie les documents sur le Tableau (« Rapprochement établi: la signature de la fiche de paie est de la même main que la lettre d'embauche »). Sinon, une marginale de l'archiviste commente, drôle et sans punition (« Rien à signaler. Tentative louable. »). Aucun essai ne se compte.
5. Un document marqué **consultation sur place** ne quitte pas son pupitre. Les autres peuvent être envoyés dans le tube (Espace sur le tube, 8 secondes de trajet): l'autre le voit alors en entier. Chaque pupitre ne tient que **deux documents** à la fois: il faut en rendre pour en recevoir.
6. Quand une affaire est complète, la conclusion s'affiche; le dossier suivant arrive par le tube.
7. Des **documents trompeurs** existent (une fausse date, une signature imitée): un rapprochement « contredit » les démasque; l'enquête est plus drôle quand on se fait avoir une fois.

**Touches.** Z Q S D (déplacer la sélection), Espace (lire, sélectionner, envoyer), E (loupe), Entrée (valider un rapprochement), Retour arrière (poser un document), C (carnet, onglet « Enquête »). Souris: cliquer un champ, glisser un document dans le tube.

**Ce que fait chaque joueur.** Chacun lit; ni l'un ni l'autre ne peut résoudre seul sans se parler. Les rôles s'échangent librement (au tube).

**Durée.** Une affaire: 8 à 15 minutes.

**Progression sur 15 heures.**

| Moment | Documents et nouveautés |
|---|---|
| Acte 1 (fiche de paie) | 2 documents, 1 rapprochement (tutoriel sur la table de la cuisine) |
| Acte 2 | 12 documents, tube pneumatique, loupe, 3 affaires (la salle, les clés, les alibis) |
| Acte 3 | plans et photos comme documents; l'affaire « le comptable » |
| Acte 4 | l'affaire des fenêtres (mesure à deux dans l'immeuble) |
| Acte 5 | le conseil: les rapprochements deviennent des **objections à réfuter en audience** |
| Suites secondaires | les trois enquêtes de l'inspectrice |

**Récompenses.** La loupe (objet de l'enquêteur), la carte de consultant de l'inspectrice, des tampons de collection (12 cartes postales de la collection), l'amitié de Corbière et d'Aubier, des marginales à lire, des conclusions qui changent le monde (un bureau se rouvre, un habitant avoue).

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

1. Une **émission** a un script de 12 à 30 répliques, des **repères sonores** attachés aux répliques (une porte, des pas, de la pluie, un orgue, un rire, un coup de gong), et des **choix de ton** à quelques répliques (joyeux, grave, mystérieux).
2. **Au micro** (Z S pour parcourir, Espace pour lire la réplique et avancer): le joueur voit le texte et peut choisir le ton (Q, S ou D) quand le choix apparaît. La réplique passe quand il appuie sur Espace: c'est lui qui donne le tempo.
3. **À la régie** (Q S D F et Espace): le joueur voit un **rail de repères** qui défile au rythme de la lecture de l'autre: des icônes (porte, pas, orage, orgue, rire) qui arrivent sur une ligne. Il appuie sur la bonne touche quand l'icône croise la ligne. Il ne voit pas le texte: il doit demander « tu en es où ? ».
4. L'**audience** (5 fenêtres lumineuses sur un petit paysage de ville) s'allume au fil de l'émission selon les tons choisis et les bruitages justes; l'indice d'écoute final donne 1 à 5 plumes. Aucune émission n'échoue: moins de plumes veut dire moins de courrier de remerciement.
5. On peut échanger les postes à la fin de chaque émission.
6. Les **cartes d'intrigue**: avant un feuilleton libre, on tire 3 cartes parmi celles qu'on possède (un lieu, un personnage, une péripétie); le script se compose de fragments liés à chaque carte. Le même épisode ne revient jamais deux fois à l'identique.

**Touches.** Z S, Espace, Q S D F; la souris sert à choisir une carte d'intrigue.

**Ce que fait chaque joueur.** Les deux sont obligatoirement actifs, l'un aux mots, l'autre aux sons, et la parole est ce qui les tient ensemble (« attends, il n'est pas encore à la porte »).

**Durée.** Une émission: 3 à 5 minutes.

**Progression sur 15 heures.**

| Moment | Émissions |
|---|---|
| Acte 1 (visa de Colombe) | le bulletin météo du matin (5 répliques) |
| Suite « Le feuilleton de minuit » | 3 émissions de répétition, le direct de la fin (30 répliques) |
| Après | le journal de 19 h, le jeu radiophonique, 4 feuilletons à cartes |
| Fête d'automne (Salon de la radio) | une émission publique en direct dans la tour |

**Récompenses.** Casque de régie (tenue), poste de radio à lampes (meuble), disques (collection des 8 airs), courrier des auditeurs (lettres reçues), amitié de Colombe, la **voix reconnue** (des habitants disent « c'est vous, la voix du feuilleton »).

**Ce qui est drôle.** Les bruitages mal placés (une porte qui claque pendant une déclaration d'amour), les phrases au mauvais ton, le feuilleton où une chaise devient un personnage secondaire; Colombe qui coupe à la pub pour vendre du savon.

**Aide.** Les repères défilent 25 % ou 50 % plus lentement; la fenêtre de la touche est plus large.

**Briques de données.**
- `emission` (id, titre, durée visée, répliques avec repères, choix de ton, plumes finales).
- `repere-sonore` (id, touche, son, durée).
- `carte-d-intrigue` (type, nom, fragments de script, condition).
- `public` (5 fenêtres, affinités de ton).

## 8. La Tournée: le triporteur et les journaux

**Intention.** Le seul moment de Hautefonte où l'on va **vite**: un petit véhicule à deux, un pilote qui sent la rue et un lanceur qui lit les adresses. Un geste physique à deux, drôle, immédiat.

**Lieu.** Les rues de la ville (3 parcours de 10 à 14 adresses chacun) partant de l'imprimerie de la Gazette (Quais), le matin de 6 h à 8 h. Le **Circuit des Tanneurs** (course de triporteurs) est le même véhicule sur un parcours fermé, le samedi après-midi.

**Règles pas à pas.**

1. Un **triporteur** a un siège de pilote et une caisse à l'avant où prend place le lanceur.
2. **Pilote** (Z pour pédaler, S pour freiner, Q et D pour diriger, Maj pour l'effort; la vitesse grimpe, l'endurance baisse): il voit la rue, les obstacles, les piétons, les passages de tramway; il ne voit pas les adresses.
3. **Lanceur** (Q et D pour viser un côté de la rue, Z et S pour la portée, Espace pour lancer): il voit la **feuille de tournée**: l'ordre des adresses, le type (porche, boîte, balcon, paillasson), et un cadre qui montre le lancer à venir. Il ne voit pas les obstacles venant devant.
4. Chaque adresse atteinte demande de **lancer au bon moment**: le pilote crie « à droite, la maison jaune ! », le lanceur lance. Un lancer réussi donne 0,30 €, un balcon 0,50 €; un journal dans la fontaine ne rapporte rien, mais fait rire le passant.
5. **Obstacles**: pigeons (il faut ralentir), flaques (la pluie rend les virages glissants), passages de tram (regarder l'horaire), marchands (un coup de sonnette), enfants.
6. Un obstacle touché fait **trébucher** le triporteur pendant 2 secondes: aucun dommage, le lanceur a juste ses journaux dispersés (il en perd 1). Aucune amende.
7. La **Course** (Circuit des Tanneurs): les deux sont aussi sur le véhicule; l'un pédale en rythme, l'autre dirige et freine; ils jouent contre le temps d'Oscar et de son équipe.

**Touches.** Pilote: Z, Q, S, D, Maj. Lanceur: Q, D, Z, S, Espace. Souris: le lanceur peut viser à la souris (optionnel). Les deux ont chacun leur clavier: aucun conflit.

**Ce que fait chaque joueur.** Complémentaires et dépendants: l'un guide sans voir le but, l'autre vise sans voir la route.

**Durée.** Une tournée: 4 à 6 minutes. La course: 3 minutes.

**Progression sur 15 heures.**

| Moment | Parcours |
|---|---|
| Acte 3 (la boîte jaune) | tournée de 6 adresses, scène de découverte |
| Suite « Le dernier numéro » | les 3 tournées; la tournée spéciale |
| Ensuite | les circuits du samedi, les livraisons de la brasserie (5 adresses) |

**Récompenses.** 5 à 9 € par tournée, casquette de porteur (tenue), un triporteur décoratif (meuble), amitié d'Oscar, record de course.

**Ce qui est drôle.** Oscar siffle les adresses comme des noms de chiens; un journal qui atterrit toujours chez la même dame; la boîte jaune; une tournée sous la pluie, à deux sur un engin prévu pour un seul et demi.

**Aide.** Les adresses surlignées, le lancer avec une visée plus tolérante (25 %, 50 %), le freinage plus doux.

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
