# Journal des versions de Duo

Les changements de l'application Duo, version par version, écrits pour les deux joueurs. Le format suit [Keep a Changelog](https://keepachangelog.com/fr/1.1.0/) et les numéros de version suivent [SemVer](https://semver.org/lang/fr/), propres à l'application (le SDK et chaque jeu ont les leurs).

À chaque version: une section `## [X.Y.Z] - AAAA-MM-JJ`, une première phrase qui résume la version (elle s'affiche dans l'avis de nouvelle version), puis les rubriques utiles parmi Ajouté, Modifié, Corrigé, Retiré et Sécurité. La publication échoue si la section de la version manque.

## [Non publié]

À publier sous le numéro 0.5.0, jamais 0.4.1 (ADR 0030, point 11): cette version porte le pont 1.3. Elle sort avant le jeu qui s'en sert, et s'installe sur les deux ordinateurs le même jour.

### Ajouté

- Votre partie est gardée sur les deux ordinateurs: l'un ou l'autre peut héberger, vous la retrouvez là où vous l'aviez laissée. Il faut cette version de Duo des deux côtés.
- Si la partie la plus avancée n'arrive pas d'un ordinateur à l'autre, le salon le dit aux deux, propose « Réessayer » et demande confirmation avant de jouer sans elle. L'invité est prévenu de ce choix, et l'hôte peut changer d'avis.
- Si vos deux ordinateurs ont deux parties différentes à la première rencontre, Duo vous les montre et l'hôte choisit laquelle continue. L'autre est mise de côté, jamais effacée.
- Si l'un des ordinateurs a été remplacé, le salon dit où se trouve votre ancienne partie et qui doit héberger pour la continuer, avant que vous n'en commenciez une autre.
- Si Duo ne reconnaît pas l'ordinateur d'en face (réinstallé, ou un autre), il vous montre le même code sur les deux écrans: rien ne passe entre eux avant que vous ayez dit tous les deux que c'est bien lui.
- Dans le salon, « Reprendre une autre sauvegarde »: les précédentes et les parties mises de côté, même anciennes, avec leur date et leur avancement. Duo demande confirmation avant d'en reprendre une.
- Dans le salon, « Toutes vos séances réunies »: vos séances, votre temps de jeu ensemble et le total de ce que vous avez fait. Une séance compte dès 5 minutes de jeu, même si elle finit par une coupure ou en quittant Duo. « Voir les séances » ouvre tout l'historique, le même sur les deux ordinateurs.
- Les jeux peuvent garder tes réglages (volume, qualité graphique) d'une séance à l'autre.
- Le numéro de version de Duo se lit dans les Réglages.

### Modifié

- Avec un jeu qui le permet, la touche Échap ouvre le menu du jeu, chez toi seulement: la partie continue chez l'autre. Pour la pause à deux, garde Échap appuyée une seconde.

### Corrigé

- Tout l'historique se fait défiler au clavier, et Échap répond toujours dans le salon.

- Quitter Duo en pleine partie (croix ou Cmd+Q) inscrit la séance chez les deux joueurs, comme « Retour au salon ». Éteindre l'ordinateur fait de même, et après une coupure de courant elle apparaît au lancement suivant.
- La mise en veille de l'ordinateur et les coupures du réseau ne comptent plus comme du temps de jeu.
- « Nouvelle partie » demande confirmation, et l'ancienne partie est mise de côté au lieu d'être recouverte.
- Si une sauvegarde ne peut pas s'écrire (disque plein, dossier bloqué), Duo le dit pendant la partie aux deux joueurs, et l'écran de fin n'annonce plus un enregistrement qui n'a pas eu lieu. Si la fin de la soirée n'a pas pu s'enregistrer, vous le lisez tous les deux avec l'heure de la dernière sauvegarde, même en relançant Duo.
- Si une soirée s'est mal enregistrée, ses sauvegardes ne sont plus effacées le lendemain: le salon vous montre les deux et l'hôte choisit avant de partir, que la plus récente soit chez l'un ou chez l'autre.
- Si Duo retrouve une sauvegarde sans pouvoir dire si elle est la dernière (horloge fausse un soir), il vous montre les deux sans trancher.
- Si l'ordinateur de l'hôte s'éteint d'un coup, vous lisez tous les deux de quelle sauvegarde vous repartirez.
- Si tes réglages d'un jeu ne peuvent pas être lus au lancement, Duo te le dit et les garde pour la prochaine partie.
- Si un antivirus retient les fichiers de Duo au lancement, Duo patiente et le dit à l'écran; s'il ne peut pas démarrer, il explique pourquoi au lieu de ne rien afficher. Un jeu retenu de la même façon revient de lui-même dans la bibliothèque, sans se retélécharger.
- Un jeu abîmé sur ton ordinateur se répare tout seul, même sans Internet quand c'est possible. S'il n'y arrive pas, le jeu reste dans la bibliothèque avec la raison et un bouton « Réessayer ». Tu peux aussi réinstaller la même version depuis un fichier.
- Deux versions différentes du jeu ne lancent plus une partie: le salon dit aux deux qui doit mettre son jeu à jour. Mettez Duo à jour sur les deux ordinateurs: resté en 0.4.0, celui qui rejoint ne peut pas prévenir l'autre.
- Quand la mise à jour d'un jeu échoue, Duo dit la vraie raison (disque plein, antivirus, fichier mauvais) et ne parle d'Internet que s'il manque.
- « Jouer quand même » tient jusqu'à ce que la mise à jour soit vraiment installée, et un téléchargement coupé reprend où il en était.
- « Rejoindre » marche au premier clic, même quand Duo cherche des mises à jour au même moment.
- Une mise à jour de jeu réussie n'est plus annoncée en échec quand l'antivirus tient encore l'ancienne version.
- Pendant une coupure, l'invité peut arrêter la partie et rentrer à l'accueil, même si l'ordinateur de l'hôte est éteint. L'accueil ne dit plus « est là » d'un ordinateur éteint pendant la coupure.
- Si vos deux ordinateurs ne sont pas à la même heure, Duo vous dit lequel paraît faux et où le corriger.
- Un disque qui ne répond plus ne fige plus le chargement: Duo revient au salon et dit pourquoi.
- Près de « C'est parti », le salon dit quelle partie va se lancer.
- L'invitation dit quelle partie t'attend, et « C'est parti » ne vaut que pour la partie affichée: si elle change, chacun le redit.
- Une sauvegarde abîmée ne fait plus repartir de zéro sans explication: Duo reprend la sauvegarde précédente ou celle de l'autre ordinateur.

## [0.4.1] - 2026-12-05

Petite mise à jour de confort, facultative: la vignette d'un jeu se rafraîchit après sa mise à jour, et une séance arrêtée par une coupure est bien classée.

Ton jeu actuel marche aussi avec la 0.4.0. Si tu installes la 0.4.1, mets-la sur les deux ordinateurs pour qu'ils aient la même version. Sauvegardes et jeux sont gardés.

### Corrigé

- Après la mise à jour d'un jeu, sa vignette dans la bibliothèque se recharge au lieu de garder l'ancienne image.
- Une séance arrêtée parce que la connexion a été coupée apparaît comme « interrompue » dans l'historique du salon.

## [0.4.0] - 2026-11-11

Duo te prévient désormais quand une nouvelle version est prête, garde l'historique de tes séances dans le salon de chaque jeu, et montre la mise à jour des jeux pendant qu'elle se fait.

Cette version reprend aussi tout le contenu de la 0.3.1, qui n'a jamais été publiée. Installe-la sur les deux ordinateurs: tes sauvegardes et tes jeux sont gardés.

### Ajouté

- Avis de nouvelle version: au démarrage, puis toutes les 6 heures si Duo reste ouvert, Duo regarde si une version plus récente est publiée. Si oui, un bandeau en haut de la bibliothèque dit « Duo X.Y.Z est disponible », résume la nouveauté et propose « Télécharger » (le bon fichier pour ton ordinateur s'ouvre dans ton navigateur; rien ne s'installe tout seul) ou « Plus tard » (le bandeau ne revient qu'au prochain lancement de Duo ou à la version suivante). Sans Internet, rien ne s'affiche et rien n'est bloqué; jamais pendant une partie.
- Dans le salon d'un jeu, un bloc « Dernières séances » montre les trois dernières séances jouées sur cet ordinateur: date, durée, avancement, et les nombres que le jeu donne (pour La Petite Ligne: jours vécus, étapes de quête franchies, entrées de collection ajoutées). Les mêmes nombres apparaissent à l'écran de fin quand on revient au salon depuis la pause.

- Venu de la 0.3.1: la mise à jour d'un jeu se voit sur sa carte et dans son salon (progression, installation, « à jour »), le jeu attend la fin de l'installation pour se lancer, et un échec propose « Réessayer » ou de jouer quand même à la version installée. Sans Internet, rien n'est bloqué. Dans le salon, Duo dit lequel des deux ordinateurs doit mettre son jeu à jour quand les versions diffèrent.

### Modifié

- Si le fichier d'une mise à jour de jeu arrive abîmé, Duo ne l'installe pas et le dit clairement; ta version actuelle du jeu reste jouable.

## [0.3.1] - 2026-11-04

Duo montre quand il télécharge la mise à jour d'un jeu et attend qu'elle soit installée avant de le lancer.

Cette version n'a jamais été publiée: tout son contenu est sorti dans la 0.4.0.

### Ajouté

- À chaque lancement de Duo, et à l'ouverture de la bibliothèque ou d'un salon si le dernier contrôle date de plus de 3 minutes, un contrôle rapide (3 secondes au plus) cherche les mises à jour des jeux.
- Une mise à jour trouvée se télécharge tout de suite. Sur la carte du jeu et dans son salon, un bandeau l'indique avec une barre de progression (« Mise à jour de La Petite Ligne vers 0.13.0 : 45 % »), puis « installation », puis « à jour ».
- Si le téléchargement échoue: un message clair, un bouton « Réessayer », et un bouton pour jouer quand même à la version installée.
- Dans le salon, si les deux ordinateurs n'ont pas la même version du jeu, Duo le dit et indique qui doit mettre son jeu à jour.

### Modifié

- Pendant une mise à jour, les boutons pour héberger, rejoindre ou lancer ce jeu sont désactivés, avec la raison affichée.
- Le téléchargement continue quand le salon est ouvert; seule une partie l'interrompt.
- Sans Internet, ou si le catalogue ne répond pas dans le délai, rien n'est bloqué: tu joues à la version installée, et la bibliothèque affiche seulement « Impossible de vérifier les mises à jour ».

## [0.3.0] - 2026-11-04

Sur le Mac, Duo ajoute le carnet de séance: Ctrl+N note en jeu ce que tu vois, avec les images des 10 secondes d'avant et d'après.

### Ajouté

- Sur le Mac, le carnet de séance: pendant une partie, Ctrl+N ouvre une note pour le studio par-dessus le jeu, qui continue (Entrée enregistre, Échap annule). La note, l'état du jeu, les images des 10 s d'avant et des 10 s d'après et deux captures de l'écran vont dans Documents > Duo > carnet-de-seance. Ctrl+Maj+N le coupe ou le rallume. Rien n'est envoyé sur Internet.
- Le pont avec les jeux passe en 1.1 (SDK 1.1.0), compatible avec les jeux en 1.0.

## [0.2.1] - 2026-11-03

Duo propose le plein écran dans ses réglages et montre, dans le salon, ce qui a changé dans le jeu.

### Ajouté

- Un onglet Réglages avec la case « Plein écran », qui suit l'état de la fenêtre; la touche est indiquée (F11 sur le PC, Ctrl+Cmd+F sur le Mac) et Duo retient ton choix.
- Dans le salon, un encadré « Quoi de neuf » donne la version installée du jeu et ses nouveautés, avec « Toutes les notes » quand le jeu les fournit, et une pastille « Nouveau » après une mise à jour.
- La Petite Ligne 0.12.0: l'aubrin, le marché du dimanche, la basse-cour, la pêche refaite, la mercerie et ses vêtements; toutes les notes sont dans le salon du jeu.

### Corrigé

- Un test de la liaison entre deux Duo échouait parfois sur la machine de construction Windows: il choisit maintenant des ports vraiment libres et attend chaque étape sans délai fixe.

## [0.2.0] - 2026-11-02

Duo met désormais à jour ses jeux tout seul, sans réinstaller l'application, et embarque La Petite Ligne 0.11.1.

### Ajouté

- Mise à jour automatique des jeux: Duo cherche les nouvelles versions au démarrage puis toutes les 6 heures, les vérifie (signature) et les installe hors des parties.
- « Installer un jeu depuis un fichier » dans la bibliothèque, en secours sans Internet.
- La Petite Ligne 0.11.1: la rue Haute et ses habitants, la maison qui grandit, les besoins, le rangement, les tenues; toutes les notes sont sur l'écran titre du jeu.

## [0.1.0] - 2026-10-31

Première préversion de Duo, pour jouer à deux à la démo de La Petite Ligne sur le réseau de la maison.

### Ajouté

- Duo pour le Mac (puce Apple) et pour le PC Windows, avec un installateur pour chacun.
- La démo de La Petite Ligne, incluse dans Duo: deux semaines au bourg d'Aubrune, du train de l'arrivée à celui du deuxième samedi, en environ deux heures (une heure par semaine), avec la sauvegarde pour la jouer en plusieurs séances.
- Un ordinateur héberge la partie, l'autre la rejoint, sur le réseau de la maison.
