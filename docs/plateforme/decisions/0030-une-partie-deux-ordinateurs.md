# ADR 0030: Une partie, deux ordinateurs

| Champ | Valeur |
|---|---|
| Statut | proposée. Décisions du manager du 2026-12-28 aux points 1 à 9, après relecture (HR01 à HR22); la définition du score (point 6) reste à valider par le client |
| Date | 2026-12-28 |
| Rédacteur | lot H des corrections d'Aubrune (sauvegardes, historique et Duo) |
| À relire par | manager, dev-plateforme, dev-reseau, lot I (réglages du jeu, C26) |
| Fonctions du cahier | F07, F08, F09; constats C15 à C19 et C26 de l'audit du 28 décembre 2026 |
| Liens | ADR 0004 (stockage de la page effacé), 0005 (pont), 0006 (compatibilité), 0007 (liaison), 0009 (données du duo; son point 10 est amendé ici, au point 6), 0017 (refus d'une ancienne étape) |

## Contexte

L'ADR 0009 prévoit une partie répliquée sur les deux machines, trois versions précédentes, une copie de l'ancienne partie quand on la remplace, un message quand une écriture échoue et un score cumulé. Duo 0.4 n'en a que la moitié: un emplacement par jeu, sur la machine qui héberge. L'audit a montré les conséquences: l'autre joueur héberge et tout repart de zéro (C16), une partie neuve recouvre la seule sauvegarde accessible (C17), un échec d'écriture est muet et l'écran de fin annonce parfois un enregistrement qui n'a pas eu lieu (C18), aucun score cumulé (C19), et les réglages du jeu s'effacent à chaque partie (C26).

Contraintes: réseau local seul; les deux joueurs gardent leur partie 0.24.0 et leur historique; un Duo 0.4 et un Duo neuf peuvent se retrouver face à face un soir de mise à jour.

## Options

| Question | Écartée | Retenue |
|---|---|---|
| Où vit la partie | déplacer tout de suite les fichiers dans `duos/<duoId>/` (ADR 0009, point 1): migration du dossier, et une version 0.4 réinstallée ne retrouve plus rien | garder `sauvegardes-locales/<jeu>/1/`, avec des champs facultatifs dans la tête |
| Transport | connexion `/duo/transfert` à part (prévue, pas écrite) | messages fiables de la liaison, morceaux de 48 Kio demandés un par un par celui qui reçoit |
| Coupure en plein transfert | file d'attente des envois | rien à garder: la comparaison recommence à la connexion suivante |
| Sauvegarde que le jeu ne sait pas relire | partie neuve d'office (ADR 0017) | retour au salon, le joueur choisit |
| Score coopératif | points par un barème | séances, temps ensemble, et la somme des nombres entiers que le jeu donne déjà |

## Décision

### 1. Où vit la partie

Un emplacement par jeu et par machine, au même endroit que Duo 0.4. La tête `head.json` gagne `ancestors` (64 empreintes), `members` (les machines des deux joueurs) et `backups` (copies de secours avec libellé, date et raison: `previous`, `replaced`, `conflict`, `refused`). Elle garde `previous`, que Duo 0.4 exige: les deux versions relisent les têtes l'une de l'autre, donc aucune migration du dossier. Trois copies précédentes et cinq copies mises de côté au plus; le reste est effacé après chaque écriture. Une partie que le jeu n'a pas su reprendre (`refused`) a ses trois places à elle, et au-delà va dans `anciennes/`: elle n'est jamais effacée.

Les révisions que la tête 0.4 ne citait plus peuvent contenir une partie recouverte par erreur: elles vont dans `anciennes/`, jamais effacées. Le rangement se fait **avant** la première tête neuve. S'il échoue (fichier tenu par l'antivirus), c'est dit au journal, la tête garde la marque `keepUncited`, aucun ménage n'a lieu, et l'écriture suivante recommence. Même protection quand la tête a dû être reprise de sa copie `.bak`.

Une tête est validée pour de bon, qu'elle vienne du réseau ou du disque: date réelle, numéro de révision borné à un milliard, taille sous le plafond du manifeste du jeu. Reçue fausse, elle est refusée; relue fausse du disque, sa date et son numéro sont remplacés, et la partie reste lisible.

Le passage à `duos/<duoId>/` et le rattachement d'une machine remplacée (ADR 0009, points 1 et 9) restent à faire.

### 2. Comment elle passe d'une machine à l'autre

Type de message `save` de la liaison: `compare`, `head`, `compared`, `want`, `part`, `missing`, `have`.

- À chaque connexion, chaque machine demande à l'autre ses têtes. Après chaque écriture, l'hôte envoie la sienne.
- Celle à qui il manque une révision la demande morceau par morceau (gzip, base64, taille annoncée vérifiée). La révision n'est rangée qu'entière et son empreinte vérifiée; la tête ne change qu'après.
- Une partie jouée avec quelqu'un d'autre ne sort pas de la machine: `members` fait foi. Pour une sauvegarde de Duo 0.4, qui ne le dit pas, Duo cherche l'identifiant des deux machines dans les octets (le jeu les enregistre).
- Le salon attend la fin de la comparaison avant « C'est parti ». Si une version plus avancée arrive pendant le lancement, l'hôte l'attend avant de charger (60 s au plus, puis retour au salon; un transfert qui n'avance plus abandonne au bout de 12 s).
- Une partie plus avancée qui n'a pas pu arriver chez l'hôte (transfert arrêté, disque plein, dossier bloqué) se dit aux deux joueurs, avec « Réessayer ». Le départ est bloqué tant que l'hôte n'a pas choisi, dans une fenêtre de confirmation, de jouer sans elle. Elle reste alors en copie sur les deux machines dès que l'échange aboutit. À la fermeture, Duo laisse 3 s au plus à l'autre machine pour recevoir la dernière sauvegarde.
- Une fois la sauvegarde chargée, la tête de l'hôte ne change plus que par la partie: ce qui arrive est comparé à la fin.

### 3. Deux copies différentes

Règle de l'ADR 0009, point 7, sans horloge: celle qui descend de l'autre l'emporte, sans rien dire; si aucune ne descend de l'autre, le plus grand numéro de révision gagne (à égalité, la plus petite empreinte), l'autre est mise de côté sur les deux machines, et le salon le dit. Quand chacune cite l'autre (une copie reprise entre-temps), le numéro départage. Une écriture prend toujours un numéro supérieur à celui connu en face: la partie jouée ce soir l'emporte sur une copie qu'on n'a pas pu aller chercher.

### 4. Partie neuve et reprise d'une copie

« Nouvelle partie » demande confirmation quand une partie existe. L'ancienne est mise de côté à la première écriture de la neuve. L'hôte reprend n'importe quelle copie depuis le salon (« Reprendre une autre copie »; « version » ne désigne que le jeu ou Duo); la partie en cours est mise de côté à son tour. C'est le bouton « Restaurer » que l'ADR 0009 laissait à décider.

Une sauvegarde illisible fait revenir à la version précédente ou à la copie de l'autre machine, et c'est dit. Une sauvegarde écrite par une version plus récente du jeu bloque le départ tant que le jeu n'est pas à jour.

**Remplace un point de l'ADR 0017**: après un refus du jeu, on n'écrit plus par-dessus. Le jeu appelle `duo.saves.refuse(message)`, Duo ramène au salon. Face à un Duo 0.4, le jeu commence une partie neuve, annoncée comme non enregistrée aux deux joueurs, au départ et à chaque pause.

### 5. Échec d'écriture

La cause (disque plein, dossier bloqué, partie trop grosse, autre) s'affiche en bandeau par-dessus le jeu, reste sur l'écran de pause jusqu'à la prochaine écriture réussie, et sur l'écran de fin. « Progression enregistrée » n'apparaît que si la sauvegarde **de sortie** est écrite. Le SDK remonte aussi les échecs qui n'atteignent jamais Duo (`saveFailed`).

### 6. Score cumulé

**Proposé, décision du manager; à valider par le client.** Fonction pure de l'historique commun, dans le salon, par jeu: nombre de séances, temps de jeu ensemble, et somme, libellé par libellé, des statistiques de séance dont la valeur est un nombre entier. Pour La Petite Ligne: jours vécus, étapes de quête franchies, entrées de collection ajoutées. Le jeu ne fournit rien de plus que `results.provideSummary` (SDK 1.2), donc les séances déjà jouées comptent.

- **Une séance compte dès qu'elle a duré 5 minutes** (`SCORE_RULES`, `data/score.ts`), quelle que soit sa fin: la partie enregistrée a avancé même si la soirée finit par une coupure. « Interrompue » reste une mention sur sa ligne. Le nombre de séances trop courtes est affiché.
- Un jeu `match` garde la règle de l'ADR 0009: une partie interrompue n'a pas de vainqueur et ne compte pas.
- L'avancement n'est pas un total: il se dit à côté de la partie proposée, comme son état.

Cela amende l'ADR 0009, point 10, et le critère H-11, pour les seuls jeux `session`.

Un jeu qui veut montrer un nombre sans qu'il s'additionne l'écrit avec son unité.

### 7. Historique commun et fin de séance

L'historique est **répliqué**: union des identifiants de séance (`h-list`, `h-refs`, `h-want`, `h-entries`, par le même type de message que les sauvegardes, `data/history-sync.ts`). Deux personnes dans la même pièce lisent le même écran.

- L'échange a lieu à chaque connexion, après les sauvegardes, puis dès qu'une séance s'inscrit.
- Deux inscriptions de la même séance se complètent par une règle qui donne le même résultat des deux côtés: la fin la mieux connue (raison, durée, date), le résumé le plus complet. La place (hôte ou invité) reste celle de chaque machine.
- Bornes: entrée validée par schéma, jeu installé, 5000 séances par jeu, 7 jours de durée, pas de date à plus d'un jour dans le futur, 40 entrées par message.
- `members` dit entre quelles machines la séance a eu lieu. Une séance avec quelqu'un d'autre ne sort pas et ne s'affiche pas en présence du partenaire. Une séance de Duo 0.4, qui ne le dit pas, suit la partie du jeu.

**Quitter Duo est une façon ordinaire de finir la soirée.** La croix et Cmd+Q, chez l'hôte comme chez l'invité, passent par la même fin que « Retour au salon » (sauvegarde de sortie, résumé, inscription chez les deux) avant de couper la liaison; Duo affiche « Duo enregistre et se ferme » pendant ces quelques secondes, et une seconde fermeture attend la même fin. Pour un arrêt brutal, un marqueur local de partie en cours (`historique-local/en-cours.json`, réécrit au départ, à chaque pause et toutes les 30 s) devient une séance interrompue au lancement suivant.

### 8. Réglages gardés par un jeu

`duo.storage` a les méthodes de `localStorage` et vit dans `<userData>/reglages-des-jeux/<jeu>.json`, par machine, jamais répliqué: 32 clés, 64 Kio. Si le fichier était illisible au lancement, il est relu et complété avant la première écriture, jamais remplacé à l'aveugle. Face à Duo 0.4, il se rabat sur le stockage de la page.

### 9. Pont 1.3

Ajouts: `init.storage`, `storageWrite`, `saveFailed`, `saveRefused`. Mineure du pont, comme le veut l'ADR 0005, point 6: `init.storage` n'est envoyé qu'à un jeu qui annonce 1.3, les messages neufs qu'à une plateforme 1.3.

| Duo | Jeu | Résultat |
|---|---|---|
| neuf | 0.24.0 (pont 1.2) | tourne; copie, confirmation et score marchent (côté Duo) |
| 0.4 (pont 1.1) | neuf (pont 1.3) | tourne; réglages gardés le temps d'une partie, échec dit par le jeu, pas de copie |
| neuf d'un côté, 0.4 de l'autre | | on joue; la partie et l'historique ne se partagent pas, et le salon du Duo neuf le dit, qu'il héberge ou non |

## Conséquences

- Les deux ordinateurs doivent avoir le Duo neuf pour partager la partie.
- Un arrêt brutal peut faire perdre jusqu'à 30 s de durée à la séance; la partie, elle, en est à sa dernière sauvegarde.
- La première rencontre après la mise à jour peut révéler deux parties différentes: la règle du point 3 s'applique, rien n'est effacé.
- Une sauvegarde de Duo 0.4 qui n'enregistre pas les identifiants des machines est partagée avec le premier Duo rencontré.

- Un jeu d'avant le pont 1.3 (0.24.0) ne sait pas rendre une sauvegarde qu'il refuse: il commence une partie neuve qui avance dans la même lignée. Duo reconnaît la ligne que ces jeux écrivent au journal (« sauvegarde non reprise », « sauvegarde illisible ») et range la partie refusée à part (point 1), chez les deux.

### À vérifier

- Sur les deux vraies machines: durée de la comparaison en Wi-Fi, écriture sous Microsoft Defender, fermeture de Duo juste après la séance, et en pleine partie depuis chaque place.
- Extinction ou mise en veille de l'ordinateur en pleine partie: la séance doit apparaître « interrompue » au lancement suivant.
- Transfert d'une partie de 20 Mo (H-16) en Wi-Fi: environ 50 allers-retours une fois compressée, non mesuré.
