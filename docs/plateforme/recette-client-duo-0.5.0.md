# Recette de Duo 0.5.0 chez vous

**Duo 0.5.0 n'est pas encore en ligne.** Tant que le studio ne te l'a pas annoncé, les liens ci-dessous donnent l'ancienne version: garde ce guide pour ce jour-là.

Duo 0.5.0 s'installe sur les deux ordinateurs le même jour, par-dessus l'ancienne version, sans rien désinstaller. Compte cinq minutes d'installation par ordinateur, puis une demi-heure de vérifications à deux (partie 4). Le reste (parties 5 et 6) se fait un autre soir, ou seulement si le cas se présente.

Ce qui change: votre partie est gardée sur les deux ordinateurs, donc l'un ou l'autre peut héberger. Duo dit aussi clairement ce qui ne va pas (sauvegarde, jeu abîmé, versions différentes) et répare tout seul quand il le peut.

Tout a été essayé par le studio sur des ordinateurs simulés, jamais sur un vrai Mac ni sur un vrai PC: c'est à cela que sert cette liste.

## Avant de commencer

- Si une fenêtre te parle de deux parties ou de deux sauvegardes, prends-la en photo **avant** de choisir. Rien n'est effacé: celle que tu ne choisis pas est mise de côté.
- Note ce qui ne va pas: le numéro de la ligne, ce que tu as fait, ce que tu as vu, et sur quel ordinateur.
- Ne supprime aucun fichier de Duo pour essayer: rien ici ne le demande.

## 1. Télécharger

Si ton Duo est en 0.4.0, un bandeau de la bibliothèque te proposera la nouvelle version avec « Télécharger ». Sinon, ces deux liens donnent toujours la dernière version:

- sur le Mac: <https://github.com/Haeev/duo/releases/latest/download/Duo-macOS.dmg>
- sur le PC: <https://github.com/Haeev/duo/releases/latest/download/Duo-Windows.exe>

## 2. Installer sur le Mac

1. Quitte Duo s'il est ouvert (menu Duo > Quitter Duo).
2. Ouvre **Duo-macOS.dmg** (dans Téléchargements), glisse l'icône de Duo sur le dossier **Applications**, puis choisis **Remplacer**.
3. Ferme la fenêtre, puis éjecte « Duo » dans la barre latérale du Finder.
4. Ouvre Duo depuis Applications. macOS dit qu'il n'a pas pu vérifier Duo: clique sur **Terminé** (surtout pas sur « Placer dans la corbeille »).
5. Menu Pomme > **Réglages Système** > **Confidentialité et sécurité**. Dans la partie « Sécurité », clique sur **Ouvrir quand même**, confirme avec ton mot de passe ou Touch ID, puis clique encore sur **Ouvrir quand même**.
6. Si macOS demande s'il laisse Duo « trouver des appareils sur des réseaux locaux », clique sur **Autoriser**. S'il ne demande rien, vérifie: Réglages Système > Confidentialité et sécurité > **Réseau local**, Duo doit être activé.

## 3. Installer sur le PC

1. Quitte Duo s'il est ouvert.
2. Télécharge **Duo-Windows.exe**. Si le navigateur dit que ce fichier n'est pas souvent téléchargé, choisis de le **conserver** (dans Edge: « ... » à côté du fichier, puis « Conserver », puis « Conserver quand même »).
3. Double-clique sur **Duo-Windows.exe**. Windows affiche « Windows a protégé votre ordinateur »: clique sur **Informations complémentaires**, puis sur **Exécuter quand même**.
4. L'installation prend quelques secondes, sans mot de passe d'administrateur, et Duo s'ouvre tout seul.
5. Si Windows demande s'il laisse passer Duo à la première partie, laisse **Réseaux privés** coché, clique sur **Autoriser**, et réponds **Oui** si Windows demande l'accord d'un administrateur.

Laisse l'antivirus allumé pendant tout ce temps: c'est justement avec lui qu'il faut essayer.

## 4. À vérifier le premier soir

### Le lancement

| | Le geste | Ce que tu dois voir | Ce qui serait un défaut |
|---|---|---|---|
| 1 | Ouvre Duo sur les deux ordinateurs, juste après l'installation. | Duo s'ouvre. S'il attend l'antivirus, une petite fenêtre le dit au bout de quelques secondes. | Rien ne s'affiche, ou un message d'erreur. |
| 2 | Dans Duo, ouvre **Réglages** et regarde « Version ». | « Tu as Duo 0.5.0 sur cet ordinateur. », sur les deux. | Un autre numéro. |
| 3 | Regarde ton pseudo, ta couleur et la bibliothèque. | Tout est là, avec tous vos jeux. | Un jeu manque, ou est dit « Abîmé » alors qu'il marchait. |
| 4 | Attends sur l'accueil. | « ... est là » en moins d'une minute, sans code à comparer. | L'autre n'apparaît pas, ou Duo demande de comparer un code alors que les deux ordinateurs se connaissaient déjà. |
| 5 | Ferme Duo quelques secondes après l'avoir ouvert, puis rouvre-le. | Il se rouvre normalement. | Il ne se rouvre pas. |

Si l'autre ordinateur n'apparaît pas: le bouton « Que faire ? » dans Duo, puis le guide [Dépannage du réseau](../guides/depannage-reseau.md).

### Votre partie, d'un ordinateur à l'autre

| | Le geste | Ce que tu dois voir | Ce qui serait un défaut |
|---|---|---|---|
| 6 | Le Mac héberge La Petite Ligne, le PC rejoint. | Le salon propose de continuer votre partie, au bon jour. La toute première fois, il peut vous montrer deux parties et demander à l'hôte de choisir. | Votre partie n'est plus proposée, ou une nouvelle commence sans qu'on vous le demande. |
| 7 | Lancez la partie. | « C'est parti » marche au premier clic, et le jeu démarre chez les deux. | Le chargement ne finit pas, ou l'un des deux reste seul. |
| 8 | Jouez au moins dix minutes, puis « Retour au salon ». | L'écran de fin dit que la partie est enregistrée. | Un doute sur l'enregistrement, ou une attente sans fin. |
| 9 | Fermez le salon. Cette fois, **le PC héberge** et le Mac rejoint. | La même partie, exactement là où vous l'avez laissée. | Une partie plus ancienne, ou aucune. |
| 10 | Jouez quelques minutes, puis revenez au Mac comme hôte. | Encore la même partie, à jour. | Un retour en arrière. |

### La progression et les scores

| | Le geste | Ce que tu dois voir | Ce qui serait un défaut |
|---|---|---|---|
| 11 | Dans le salon, regarde la partie proposée. | Son avancement est écrit à côté d'elle (« Avancement: ... »), pareil sur les deux écrans. Une ancienne version du jeu peut ne pas le donner: Duo n'affiche alors rien. | Deux avancements différents. |
| 12 | Regarde « Toutes vos séances réunies ». | Le nombre de séances, le temps joué ensemble et les totaux du jeu. Pas de progression ici: c'est voulu. | Des nombres différents sur les deux ordinateurs. |
| 13 | Compare avec votre soirée. | La séance de plus de cinq minutes est comptée. Une séance plus courte est dite « non comptée ». | Une vraie séance manque, ou compte deux fois. |
| 14 | Ouvre « Voir les séances ». | Le même historique sur les deux ordinateurs. | Une séance présente d'un seul côté. |

### Les autres sauvegardes

| | Le geste | Ce que tu dois voir | Ce qui serait un défaut |
|---|---|---|---|
| 15 | Chez l'hôte, ouvre « Reprendre une autre sauvegarde ». | La liste s'ouvre vite, sur le PC aussi, avec dates et avancement. | Plusieurs secondes d'attente, ou une liste vide alors que vous avez beaucoup joué. |
| 16 | Reprends-en une, puis reviens à celle de ce soir par le même chemin. | Duo demande confirmation à chaque fois, et vous retrouvez la partie de ce soir. | La partie de ce soir n'est plus dans la liste. |

## 5. Un autre soir: quand quelque chose se coupe

Ces essais ne risquent pas votre partie: au pire, vous repartez de la dernière sauvegarde. Jouez quand même quelques minutes sans rien d'important.

| | Le geste | Ce que tu dois voir | Ce qui serait un défaut |
|---|---|---|---|
| 17 | Coupe le Wi-Fi d'un ordinateur en pleine partie, attends vingt secondes, remets-le. | La partie se met en pause. Au retour du Wi-Fi, elle reprend au même endroit quand vous avez choisi « Reprendre ». | La partie s'arrête, ou reprend différemment chez les deux. |
| 18 | Ferme Duo en pleine partie (la croix sur le PC, Cmd+Q sur le Mac), puis rouvre-le. Une fois chez l'hôte, une fois chez l'invité. | La partie est enregistrée et la séance apparaît dans l'historique, chez les deux. | La séance manque, ou la partie a reculé. |
| 19 | Éteins l'ordinateur de l'hôte en pleine partie, par le menu normal (pas en coupant le courant). | L'autre peut arrêter la partie et rentrer à l'accueil. Au retour, vous lisez tous les deux de quelle sauvegarde vous repartez. | L'invité reste bloqué, ou rien n'explique d'où vous repartez. |
| 20 | Ferme le capot du Mac pendant une partie, attends dix minutes, rouvre-le. Refais-le avec la veille du PC. | Duo se retrouve ou s'arrête proprement. Les dix minutes de veille ne comptent pas dans le temps de jeu. | Une séance trop longue, ou un écran figé. |
| 21 | À la prochaine mise à jour d'un jeu, coupe Internet pendant le téléchargement, puis remets-le et choisis « Réessayer » s'il est proposé. | Le téléchargement aboutit. Il devrait reprendre où il en était, sans repartir de zéro. | Il échoue à chaque fois, ou repart toujours de zéro. |

## 6. Si cela arrive: ne le provoque pas

Lis cette partie une fois, puis reviens-y le jour où tu vois l'un de ces cas.

| | Ce qui se passe | Ce que tu dois voir, et le geste qui aide | Ce qui serait un défaut |
|---|---|---|---|
| 22 | **Le jeu se ferme tout seul en pleine partie**, surtout sur le PC. Compte les secondes jusqu'à ce que le salon réponde bien, et note-les. | Duo revient au salon et relit tous les fichiers du jeu en arrière-plan. Si l'un d'eux est abîmé, le salon se ferme et Duo répare le jeu. | Le salon est lent ou figé pendant cette relecture, ou le jeu retombe à chaque partie sans que Duo dise rien. |
| 23 | **L'antivirus retient un fichier du jeu.** | Duo le dit et réessaie. Attends un instant, puis « Réessayer ». Si cela recommence, vérifie les réglages de l'antivirus. | Un jeu sain dit « Abîmé » pour de bon, ou une mise à jour réussie annoncée ratée. |
| 24 | **Le disque est plein.** | Pendant la partie, les deux joueurs lisent que la sauvegarde ne s'écrit plus, et pourquoi. Libère de la place: Duo dit que la sauvegarde fonctionne de nouveau. | Aucun message, ou un écran de fin qui dit « enregistrée » à tort. |
| 25 | **Le jeu est dit « Abîmé ».** | La carte dit pourquoi, et propose « Réessayer » et « Installer depuis un fichier ». Tes sauvegardes ne sont pas touchées. | La carte ne propose rien, ou le jeu disparaît. |
| 26 | **Vous n'avez pas la même version du jeu**, avec Duo 0.5.0 des deux côtés. | Le salon dit qui doit mettre son jeu à jour, et la partie ne part pas. | La partie part quand même. |
| 27 | **Tu as remis une version plus ancienne d'un jeu abîmé, puis relancé Duo sans Internet.** La version récente peut tarder à revenir une fois Internet là: c'est une limite connue. | Ouvre la bibliothèque ou un salon: Duo la cherche de nouveau. S'il venait de chercher, refais-le trois minutes plus tard. | Elle ne revient pas non plus après ce geste. |
| 28 | **Deux jeux se réparent à la suite, et tu ouvres un salon au milieu.** Le premier peut rester marqué en installation: c'est une limite connue. | Ferme le salon: le jeu se libère. | Il reste bloqué, salon fermé. |
| 29 | **L'un des ordinateurs est remplacé, ou Duo y repart de zéro.** | Le même code s'affiche sur les deux écrans. S'il est identique, dites-le tous les deux; sinon, choisis « Ce n'est pas le même code ». | Les deux codes diffèrent alors que vous êtes seuls sur le réseau, ou vos parties passent sans votre accord. |
| 30 | **L'heure d'un des ordinateurs est fausse.** | Duo dit lequel paraît faux, et où le corriger. | Votre partie recule, ou une sauvegarde est choisie sans vous demander. |
| 31 | **Un seul ordinateur est passé en 0.5.0.** | Vous pouvez jouer, mais la partie ne se partage pas entre les deux: mettez l'autre à jour. Après cela, pas de code à comparer. | La partie de l'un des deux a disparu. |

**Pour envoyer un problème au studio**: le rapport en un clic que tu avais demandé n'existe pas encore dans Duo. En attendant, envoie à la main le fichier du jour, surtout après une ligne 22: le studio y lit la durée exacte de la relecture. Il est dans le dossier `logs` de Duo: colle `%APPDATA%\Duo\logs` dans la barre d'adresse de l'explorateur de fichiers sur le PC, ou `~/Library/Application Support/Duo/logs` dans Finder > Aller > Aller au dossier sur le Mac. Duo retire de ce fichier ton nom de compte et celui de l'ordinateur. Ne change rien d'autre dans ce dossier.

## 7. Revenir à la 0.4.0 si quelque chose casse

Préviens d'abord le studio: souvent, il y a plus simple. Si tu reviens en arrière, fais-le sur les deux ordinateurs. Dans les essais du studio, la 0.4.0 relit les sauvegardes de la 0.5.0 et continue la partie; une soirée entière à deux après ce retour n'a pas été essayée. Un jeu sorti après la 0.5.0 peut aussi demander la 0.5.0 pour se lancer.

- sur le Mac: télécharge <https://github.com/Haeev/duo/releases/download/v0.4.0/Duo-macOS.dmg>, glisse Duo sur Applications et choisis **Remplacer**, puis repasse par **Ouvrir quand même** (partie 2, étapes 4 et 5);
- sur le PC: Démarrer > **Paramètres** > **Applications** > **Applications installées**, « ... » à côté de Duo > **Désinstaller** (tes parties restent sur l'ordinateur), puis télécharge <https://github.com/Haeev/duo/releases/download/v0.4.0/Duo-Windows.exe> et installe-le comme en partie 3.
