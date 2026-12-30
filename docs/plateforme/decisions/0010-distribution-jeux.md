# ADR 0010: Distribution des jeux

| Champ | Valeur |
|---|---|
| Statut | acceptée (manager, 2026-10-30) |
| Date | 2026-10-30 |
| Rédacteur | architecte-technique |
| À relire par | ingenieur-build (publication et signature en CI), dev-plateforme (installation), dev-reseau (copie par la liaison) |
| Fonctions du cahier | F12, F13, F04; section 6 (« paquets signés, installés sans réinstaller l'application », dépôt public) |
| Liens | ADR 0005 (manifeste), 0006 (choix de la version), 0011 (installateurs et mises à jour de Duo, ingenieur-build) |

## Contexte

F12: ajouter ou mettre à jour un jeu sans réinstaller l'application; téléchargement automatique en arrière-plan, jamais pendant une partie; copie depuis l'autre ordinateur par le réseau local si l'un n'a pas Internet; installation depuis un fichier en recours; Internet sert seulement à récupérer les jeux. F13 1.0: on joue la version la plus récente présente sur l'une des deux machines, copiée vers l'autre en une action (ADR 0006). Le dépôt `Haeev/duo` est public (Q3): ses fichiers de release se téléchargent sans authentification. Pas de CDN, pas de serveur du studio.

Faits vérifiés le 2026-10-30: les adresses directes `https://github.com/<dépôt>/releases/download/<tag>/<fichier>` d'un dépôt public répondent par une redirection vers le fichier, sans jeton et sans consommer le quota de l'API GitHub (c'est ainsi que `@electron/get` télécharge Electron); Node vérifie Ed25519 sans dépendance (`crypto.verify(null, ...)`, essai jetable: signature de 64 octets, falsification détectée); yauzl 3.4.0 refuse d'office les noms d'entrée absolus, avec `..` ou des barres obliques inverses (`validateFileName`, appliqué à chaque entrée tant que `decodeStrings` est vrai, lu dans sa documentation).

## Options

### Mode de distribution

| Option | Satisfait F12 et F13 | Sans Internet | Coût |
|---|---|---|---|
| A. Jeux embarqués dans l'application | non: chaque jeu impose une nouvelle installation et ses alertes de sécurité | oui | nul |
| B. Paquets publiés sur GitHub Releases, catalogue téléchargé | F12 en partie: une machine sans Internet n'a pas le jeu | jeux déjà installés seulement | moyen |
| C. B, plus copie par le réseau local de la version la plus récente, dans un sens ou dans l'autre, plus import d'un fichier | oui | oui, si l'autre machine a le jeu | moyen |
| D. Fichiers du jeu servis directement par l'autre machine, sans installation | oui | oui | contenu distant dans une vue, rechargé à chaque partie, CSP liée à une adresse du LAN, rien si l'autre machine s'éteint |

### Format et signature du paquet

| Option | Pour | Contre |
|---|---|---|
| Archive zip et signature détachée (fichier à côté) | simple à produire | deux fichiers à garder ensemble, notamment pour l'import manuel |
| Archive zip qui contient la liste signée de ses fichiers (`duo-files.json` et sa signature) | un seul fichier, vérifiable partout (téléchargement, copie LAN, import); chaque fichier extrait est contrôlé par son empreinte | un petit format à définir |
| Archive tar.gz | flux simple | pas d'accès direct aux entrées; même question de signature |

### Fichiers servis au jeu

| Option | Pour | Contre |
|---|---|---|
| Paquet extrait dans le dossier de données | `duo-game://` lit des fichiers ordinaires (flux, requêtes partielles pour les musiques) | extraction à l'installation, place disque doublée tant que l'archive est gardée |
| Fichiers lus directement dans l'archive | installation par simple renommage | requêtes partielles sur des entrées zip, code du protocole plus délicat |

## Décision

**Option C**, archive zip autoportée et signée, paquet extrait.

### 1. Paquet

- Fichier `<id>-<version>.duogame`: une archive zip (créée par yazl, dates figées pour des archives reproductibles) qui contient le site construit du jeu, son manifeste `duo-game.json` (ADR 0005), `duo-files.json` (chemin, taille et SHA-256 de chaque fichier, manifeste compris) et `duo-files.sig` (signature Ed25519 de `duo-files.json`, avec l'identifiant de la clé).
- **Vérification**, identique pour un téléchargement, une copie LAN ou un import: signature de `duo-files.json` par une clé de confiance, manifeste valide, chaque entrée de l'archive listée et d'empreinte juste, aucune entrée de trop, nom d'entrée valide (yauzl), taille totale extraite au plus 200 Mo (plafond de la plateforme; budget conseillé d'un jeu: 50 Mo, `architecture.md` section 14).
- **Clés**: la clé privée de publication vit dans les secrets GitHub Actions et ne sort jamais de la CI; l'application embarque la liste des clés publiques de confiance (identifiant et clé), ce qui permet de préparer une rotation en publiant une version de Duo qui connaît déjà la clé suivante. Une clé de test, versionnée dans le dépôt, n'est connue que des versions de test (ADR 0013): ce n'est pas un secret, puisqu'une version publiée la refuse.

### 2. Catalogue

`catalogue.json` attaché à une release de référence au tag fixe `catalogue`, lu à l'adresse `https://github.com/Haeev/duo/releases/download/catalogue/catalogue.json`. Il porte un `schema` et, pour la dernière version de chaque jeu: identifiant, version, extrait du manifeste (nom, description, mode, durée, `sdk`), taille, adresse du paquet (release au tag `jeu-<id>-v<version>`) et SHA-256 de l'archive, pour écarter un téléchargement abîmé avant toute extraction. Le catalogue n'est pas signé: la signature de chaque paquet suffit, et la règle « jamais de retour en arrière » (ADR 0006) écarte la reprise d'un ancien paquet valide. L'application n'utilise jamais l'API GitHub.

### 3. Publication (ingenieur-build, en CI)

Sur un tag `jeu-<id>-v<version>`: tests du jeu, construction, contrôle du manifeste et des budgets de poids, archive, liste des fichiers, signature, release, puis mise à jour du catalogue. Une version déjà publiée ne se republie jamais. Les releases des jeux et celle du catalogue se créent avec `--latest=false`: la marque « Latest » reste réservée aux releases de l'application, que lisent le guide et l'avis de nouvelle version (ADR 0011). Les releases immuables de GitHub restent désactivées tant que `catalogue.json` est réécrit dans sa release à chaque publication (demande de l'ADR 0011).

### 4. Recherche et téléchargement (H-28)

- Au démarrage, une fois le lanceur affiché (pour ne pas retarder le démarrage, CA-PF-088), puis toutes les 6 heures, et sur « Chercher de nouveaux jeux »; seulement si Internet répond.
- Aucun téléchargement pendant une partie (en jeu ou en pause); un téléchargement en cours se suspend au départ et reprend au retour au salon.
- Nouveau jeu ou mise à jour: téléchargés et installés sans action, puis notification. Seules les versions que l'application sait faire tourner (pont suffisant) sont téléchargées; les autres apparaissent indisponibles avec M-13.
- Échec: nouvel essai après 1, 5 puis 15 minutes; après 3 échecs de suite, Duo attend « Réessayer maintenant » ou le démarrage suivant.

### 5. Installation

1. Archive reçue dans `games/.incoming/` (fichier `.part` pendant le transfert), empreinte contrôlée.
2. Vérification complète (point 1), extraction dans `games/<id>/<version>.tmp/`, contrôle de chaque fichier.
3. Renommage en `games/<id>/<version>/`, puis bascule atomique du pointeur `games/<id>/current.json`.
4. L'archive est gardée (`games/<id>/<version>.duogame`) pour la copie vers l'autre machine. L'ancienne version est supprimée dès qu'aucune partie ne l'utilise.

Précisions du 2026-12-29 (constats SG01 à SG05):

- Chaque fichier extrait et l'archive gardée sont forcés sur le disque avant la bascule du pointeur. La liste des fichiers et de leurs tailles est écrite à côté d'eux (`games/<id>/<version>/duo-files.json`) et comparée à chaque lecture de la bibliothèque: un fichier absent, vide ou tronqué rend le jeu abîmé. Un jeu installé par Duo 0.4.0 n'a pas cette liste: elle se refait à la première lecture, d'après celle, signée, de l'archive gardée à côté; sans archive valable, seuls son manifeste et sa page d'entrée sont contrôlés.
- Un jeu abîmé se répare d'abord depuis son archive locale (trois tentatives, de plus en plus espacées, relancées par « Réessayer »), puis en ligne, un paquet une seule fois tant que le joueur ne demande pas « Réessayer ». Un échec passager garde le paquet reçu pour l'essai suivant. « Réparé » ne se dit qu'après relecture. Tant que la version réparée est tenue par un autre programme, rien ne se dit et rien ne s'efface: celle que Duo fournit et montre à sa place ne prouve rien. Le ménage ne touche à rien si la version à garder n'est pas celle que `current.json` désigne.
- Le pointeur écrit, l'installation est réussie. L'ancienne version ne s'efface qu'une fois la neuve relue saine par la bibliothèque; tenue par un autre programme, elle attend l'installation suivante. Lectures, écritures et renommages patientent cinq secondes devant un antivirus.
- Une erreur du système (disque plein, fichier tenu) n'accuse jamais le paquet: il est gardé et repris. L'archive locale se remplace par une copie entière, jamais par-dessus la bonne; ne pas pouvoir la garder n'est pas un échec d'installation.
- Un jeu abîmé garde sa carte dans la bibliothèque, sans pouvoir se lancer: elle dit la cause (disque plein, Internet absent, fichiers tenus, remis puis repris, paquet mauvais, Duo trop ancien, rien au catalogue) et propose « Réessayer » et « Installer depuis un fichier », jamais « Jouer quand même ». Invité par l'autre joueur, l'ordinateur dit pourquoi il ne peut pas rejoindre; l'hôte n'en est pas prévenu. Un jeu trouvé abîmé alors que le salon est ouvert se dit en face (message `broken`, avant le départ ou la fermeture; un Duo 0.4.0 lit seulement le départ). Son champ facultatif `held: true` dit que les fichiers sont retenus par un autre programme, et non abîmés: l'autre joueur lit alors « retient le jeu », jamais « abîmé ». Absent, il vaut « abîmé ». Le message n'est jamais envoyé à un Duo 0.4.0.
- La version installée est abîmée et Duo en fournit une plus ancienne: l'ancienne se joue, et sa carte dit que la récente est abîmée et se répare. Une partie écrite par la récente n'est ni lancée, ni remplacée par l'ancienne sans choix (M-34).
- Un fichier tenu un instant ne ramène pas à la version, plus ancienne, fournie avec Duo; un dossier installé disparu en entier se répare comme un jeu abîmé.
- Un téléchargement qui ne reçoit plus rien pendant 30 s s'abandonne. Ce qui est reçu reste, et l'essai suivant demande la suite (`Range`) si le serveur le permet; l'empreinte du paquet entier juge le tout. Si c'est le disque qui ne prend plus rien, Duo le dit. Un paquet retiré par un autre programme avant l'installation n'est pas dit mauvais. Un catalogue qui répond mal (erreur du serveur) ne fait pas dire qu'Internet manque.
- Installer depuis un fichier n'attend que la fin de la partie, du décompte et du salon où l'on est: l'invitation de l'autre joueur ne l'empêche pas.
- Le ménage interrompu par la fermeture de Duo reprend au lancement suivant, pour chaque jeu lu entier. Les dossiers de passage (`*.tmp`) s'effacent avant toute installation: sur un disque presque plein, leur place compte.
- Une version posée au salon, mais tenue, se relit sans attendre que le salon se ferme.
- Des fichiers à la bonne taille peuvent être faux: après deux démarrages ratés de suite, ou dès le premier plantage en pleine partie, Duo contrôle leurs empreintes, et répare le jeu si l'une diffère; en attendant, la version fournie avec Duo se joue s'il y en a une. Si elle est au moins aussi récente, rien ne manque et rien ne se dit: Duo remet la copie installée depuis son archive ou, sans archive bonne, l'écarte, pour ne pas la resservir au lancement suivant. Ce contrôle passe à son tour dans la file des installations, et abandonne sans rien conclure si le disque ne répond pas.
- Les relectures d'un fichier tenu se comptent par jeu, et repartent de zéro à la pose d'une version.
- **Exception, au choix du joueur**: un jeu abîmé peut être remplacé par une version plus ancienne, choisie depuis un fichier. Duo ne le fait jamais de lui-même, le propose dans une fenêtre, et M-34 protège la partie écrite par la récente. Un jeu sain ne recule jamais. **Limite**: deux versions différentes ne jouent pas ensemble, et l'autre ordinateur, dont le jeu est sain, ne peut pas reculer: ce retour ne sert que s'il a exactement la même version ancienne. La fenêtre le dit, d'après la version qu'annonce l'autre Duo. Une version plus ancienne que celle fournie avec Duo n'est pas proposée: la fournie se joue déjà. L'archive de la récente reste, et la ramène au lancement suivant, même sans Internet, avant toute recherche en ligne. Pour réparer l'ancienne, elle ne sert qu'en dernier recours: la propre archive de l'ancienne passe d'abord, et ses trois tentatives; à la troisième, une version qui marche vaut mieux qu'aucune. La récente revient d'elle-même dès qu'elle se retélécharge: faute d'Internet, Duo la cherche chaque minute, et à chaque lancement. Revenue, elle n'efface pas l'ancienne: celle-ci attend le lancement où la récente est encore saine. Revenue deux fois d'elle-même et deux fois abîmée, elle attend « Réessayer »: le compte se garde dans `games/.retours.json` (absent ou illisible, il vaut zéro) et s'oublie dès qu'elle est encore saine au lancement qui suit son retour. Seul un paquet qui vient d'échouer à la réparer attend le lancement suivant, ou « Réessayer »: il ne remplace pas en boucle une version qui marche. Après une relance de Duo sans Internet, la recherche suit le rythme ordinaire: 1, 5 puis 15 minutes, puis toutes les 6 heures, ou à l'ouverture de la bibliothèque ou d'un salon.
- « Jouer quand même » vaut jusqu'à ce que la nouvelle version s'installe: les essais automatiques continuent sans refermer le lancement, et « Réessayer » reste à l'écran.
- Au lancement, si la version installée, plus récente, ne se lit pas encore, celle que Duo fournit ne se montre pas à sa place: Duo dit qu'il relit ses jeux, puis, s'il n'y arrive pas, montre l'ancienne en le disant.
- Une mise à jour ratée d'un jeu sain dit sa cause: Internet seulement si le catalogue ne répond pas; sinon la place, les fichiers tenus, le paquet mauvais, ou un téléchargement qui n'a pas abouti.
- Quand un jeu abîmé n'attend plus qu'Internet, la recherche recommence chaque minute, sans se montrer ni remplir le journal, et s'arrête dès que le jeu est remis: la carte ne promet que ce que Duo fait.
- Un jeu qui plante, ou qui ne se charge pas, se fait relire aussitôt, même salon ouvert. S'il est abîmé, le salon se ferme chez les deux. Il se ferme aussi quand la version fournie avec Duo prend le relais: ce n'est plus celle que le salon avait choisie. Un salon ouvert sur la version fournie, la récente déjà abîmée, reste ouvert.
- Une version posée mais encore tenue par l'antivirus ne s'annonce, et n'efface l'ancienne, qu'une fois montrée. Un paquet refusé n'est plus retéléchargé tant que le joueur ne demande pas « Réessayer ».
- Aucune partie de ce jeu ne démarre pendant son installation, et rien ne s'installe pendant une partie ou son décompte.
- Importer la version déjà installée compare ses fichiers à ceux du paquet, empreintes comprises, et la réinstalle s'ils diffèrent.

Un jeu n'est jamais installé pendant qu'il est choisi dans un salon ou joué (CA-PF-089). Aucune version n'en remplace une plus récente (ADR 0006).

### 6. Copie par le réseau local

Quand la règle de l'ADR 0006 demande une copie, la machine qui a la version la plus récente envoie son archive par la liaison (ADR 0007), en flux, avec reprise après coupure; la machine qui la reçoit l'installe comme un téléchargement (point 5), la progression s'affiche sur les deux. Déclencheurs: « Installer et rejoindre » ou « Mettre à jour et rejoindre » sur l'invitation, « Mettre à jour » dans le salon de l'hôte en retard (UX section 9). Proposition à ux-ui-designer: dans la bibliothèque d'une machine, un jeu que seule l'autre machine possède apparaît avec « Copier depuis l'ordinateur de Camille » (même mécanisme, une action), pour couvrir F12 quand l'une n'a pas Internet en dehors d'un salon.

### 7. Import depuis un fichier

« Installer un jeu depuis un fichier » (bibliothèque): choix d'un `.duogame` par la boîte de dialogue du système, puis même vérification et même installation. Recours sans Internet, ou si le dépôt devient privé.

### 8. Jeu témoin

Le jeu témoin est un paquet signé comme les autres, copié dans les ressources de l'application au moment de l'empaquetage et installé au premier lancement (ou si la version embarquée est plus récente que l'installée). Il se joue donc sans rien télécharger et se copie par le LAN comme les autres.

### 9. Si le dépôt passe en privé

Les fichiers de release d'un dépôt privé exigent une authentification, et embarquer un jeton dans l'application est exclu (secret diffusé). Parade retenue: un second dépôt public réservé aux fichiers publiés (par exemple `Haeev/duo-jeux`), alimenté par la CI du dépôt privé grâce à un jeton rangé dans ses secrets; l'adresse du catalogue change dans une version de Duo. Recours: import manuel des paquets. Effets à prévoir: minutes de CI comptées sur un dépôt privé (2 000 par mois sur le plan gratuit, macOS compté dix fois), avis de nouvelle version de Duo à faire pointer vers le dépôt public (ADR 0011).

## Conséquences

- Un jeu se publie sans nouvelle version de Duo; chaque machine le reçoit par Internet ou par l'autre machine.
- Le code d'un paquet ne s'exécute jamais avec les droits de Node: il est servi par `duo-game://` dans une vue en bac à sable (ADR 0004). La signature protège surtout la copie LAN (un appareil du réseau qui se ferait passer pour l'autre machine) et l'import de fichiers.
- La menace d'un compte GitHub compromis n'est pas couverte: la clé privée vit dans ses secrets. Accepté pour un jeu familial en réseau local.
- La place disque d'un jeu est environ doublée (archive gardée pour la copie, fichiers extraits).
- Mises à jour complètes en version 1, pas de différentiel: un correctif d'un jeu de 100 Mo se télécharge entier.

### À vérifier

- Débit de la copie LAN d'un paquet de 50 Mo en Wi-Fi chez le client, et sa reprise après coupure (CA-PF-126).
- Requêtes partielles du protocole `duo-game://` pour la lecture en flux des musiques (lot L4).
- Comportement des redirections de GitHub Releases derrière le mandataire de l'environnement cloud et en CI (lot L11).

## Précision: empreinte du catalogue (Duo 0.4.0, 2026-11-11)

- Le flux `.github/workflows/jeux.yml` écrit le `sha256` de chaque archive (`outils/publication-jeu.mjs`, contrôlé par `sha256sum -c` avant la release); le catalogue public le porte pour chaque jeu (relevé le 2026-11-11).
- L'application contrôle cette empreinte pendant le téléchargement, avant toute installation, depuis le lot L11. Depuis 0.4.0, un écart se dit en clair dans le bandeau du jeu (« Le fichier de la mise à jour ... est arrivé abîmé : Duo ne l'a pas installé. Ta version ... reste jouable »), cause `integrity`; l'archive est supprimée, la version installée n'est pas touchée et « Jouer quand même » la lance.
- À la lecture, `sha256` devient facultatif: une entrée d'un catalogue ancien sans empreinte est acceptée (journal `catalogue-entry-without-sha256`), la signature du paquet restant contrôlée à l'installation. Avant 0.4.0, une telle entrée était écartée.

