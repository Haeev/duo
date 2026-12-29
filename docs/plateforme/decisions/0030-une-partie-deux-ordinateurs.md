# ADR 0030: Une partie, deux ordinateurs

| Champ               | Valeur                                                                                                                                                                                      |
| ------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Statut              | proposée. Décisions du manager du 2026-12-28 aux points 1 à 9, après relectures (HR01 à HR22, HV01 à HY10, HZ01 à HE07); la définition du score (point 6) reste à valider par le client     |
| Date                | 2026-12-28                                                                                                                                                                                  |
| Rédacteur           | lot H des corrections d'Aubrune (sauvegardes, historique et Duo)                                                                                                                            |
| À relire par        | manager, dev-plateforme, dev-reseau, lot I (réglages du jeu, C26)                                                                                                                           |
| Fonctions du cahier | F07, F08, F09; constats C15 à C19 et C26 de l'audit du 28 décembre 2026                                                                                                                     |
| Liens               | ADR 0004 (stockage de la page effacé), 0005 (pont), 0006 (compatibilité), 0007 (liaison), 0009 (données du duo; son point 10 est amendé ici, au point 6), 0017 (refus d'une ancienne étape) |

## Contexte

L'ADR 0009 prévoit une partie répliquée sur les deux machines, trois versions précédentes, une copie de l'ancienne partie quand on la remplace, un message quand une écriture échoue et un score cumulé. Duo 0.4 n'en a que la moitié: un emplacement par jeu, sur la machine qui héberge. L'audit a montré les conséquences: l'autre joueur héberge et tout repart de zéro (C16), une partie neuve recouvre la seule sauvegarde accessible (C17), un échec d'écriture est muet et l'écran de fin annonce parfois un enregistrement qui n'a pas eu lieu (C18), aucun score cumulé (C19), et les réglages du jeu s'effacent à chaque partie (C26).

Contraintes: réseau local seul; les deux joueurs gardent leur partie 0.24.0 et leur historique; un Duo 0.4 et un Duo neuf peuvent se retrouver face à face un soir de mise à jour.

## Options

| Question                                 | Écartée                                                                                                                                                  | Retenue                                                                                    |
| ---------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------ |
| Où vit la partie                         | déplacer tout de suite les fichiers dans `duos/<duoId>/` (ADR 0009, point 1): migration du dossier, et une version 0.4 réinstallée ne retrouve plus rien | garder `sauvegardes-locales/<jeu>/1/`, avec des champs facultatifs dans la tête            |
| Transport                                | connexion `/duo/transfert` à part (prévue, pas écrite)                                                                                                   | messages fiables de la liaison, morceaux de 48 Kio demandés un par un par celui qui reçoit |
| Coupure en plein transfert               | file d'attente des envois                                                                                                                                | rien à garder: la comparaison recommence à la connexion suivante                           |
| Sauvegarde que le jeu ne sait pas relire | partie neuve d'office (ADR 0017)                                                                                                                         | retour au salon, le joueur choisit                                                         |
| Score coopératif                         | points par un barème                                                                                                                                     | séances, temps ensemble, et la somme des nombres entiers que le jeu donne déjà             |

## Décision

**Règle de fond.** Duo n'efface jamais une partie que les joueurs n'ont pas choisi d'effacer, et ne remplace jamais la partie courante par une autre sans que les deux salons le disent. Tout ce qui suit s'y plie.

### 1. Où vit la partie

Un emplacement par jeu et par machine, au même endroit que Duo 0.4. La tête `head.json` gagne `ancestors` (512 empreintes: des dizaines d'heures de retard restent un simple rattrapage), `members` (les machines des deux joueurs) et `backups` (copies de secours avec libellé, date et raison: `previous`, `replaced`, `conflict`, `refused`). Cinq marques facultatives: `alone` (partie jamais comparée avec l'autre machine), `over` (soirée jouée exprès sans la partie d'en face), `unsure` (horloges trop éloignées ce soir-là), `restored` (copie reprise exprès) et `rescued` (une sauvegarde plus récente était abîmée: les deux salons le disent jusqu'à la suivante). Elle garde `previous`, que Duo 0.4 exige: les deux versions relisent les têtes l'une de l'autre, donc aucune migration du dossier. Trois sauvegardes précédentes, cinq parties mises de côté et trois parties refusées par le jeu (`refused`) sont citées. Au-delà, seule une sauvegarde précédente **de la même partie** s'efface; une partie mise de côté ou refusée qui perd sa place va dans `anciennes/`, sur chaque machine qui l'a, et n'est jamais effacée.

**Aucune révision écrite par Duo 0.4 n'est jamais effacée.** N'importe laquelle peut être une partie recouverte par erreur: celles que la tête ne citait plus sont déplacées dans `anciennes/`; la courante et ses trois précédentes, qui sortiraient des places en quelques écritures, y sont copiées, relues et forcées sur le disque avant que la tête ne les dise rangées. Le rangement se fait **avant** la première tête neuve. S'il échoue (fichier tenu par l'antivirus), c'est dit au journal, la tête garde la marque `keepUncited` et la liste `toArchive`, aucun ménage n'a lieu, et l'écriture suivante recommence. Même protection quand la tête a dû être reprise de sa copie `.bak`; le salon dit alors que la dernière sauvegarde manque, jusqu'à la suivante. Une révision abîmée au moment d'être rangée laisse une ligne au journal (`archive-damaged`).

Une tête est validée pour de bon, qu'elle vienne du réseau ou du disque: date réelle, numéro de révision borné à un milliard, taille sous le plafond du manifeste du jeu. Reçue fausse, elle est refusée; relue fausse du disque, sa date est remplacée par celle du fichier et son numéro par le plus grand connu, une copie de secours à la date fausse garde sa place, et la partie reste lisible. Un numéro reçu qui dépasse le nôtre de plus d'un million n'est pas suivi, il épuiserait les numéros: si c'est la même partie, Duo garde son contenu avec un numéro d'ici; sinon il la dit abîmée.

**Taille d'`anciennes/`** (accepté comme report par le manager, HS14: le dossier n'a pas de borne). Il grandit une fois pour toutes à la mise à jour depuis Duo 0.4, puis d'une partie mise de côté ou refusée à la fois, quand les places sont prises. Au-delà de 500 Mo pour un jeu, Duo le signale au journal (`archive-large`) et n'efface rien. L'étape suivante, à faire quand le cas se présentera: le salon dit la place prise et propose d'ouvrir la liste, partie par partie, avec sa date; seul un joueur efface, après confirmation.

Chaque révision qui a été tête ou copie a sa fiche (`fiches/<empreinte>.json`: nom, date, joueurs, format). Grâce à elle, les parties d'`anciennes/` se proposent en fin de liste dans « Reprendre une autre sauvegarde » (« partie plus ancienne »), et si `head.json` et sa copie sont perdus ensemble, les sauvegardes saines y sont aussi (« sauvegarde retrouvée »). Trente parties au plus et cinq sauvegardes ordinaires, les plus récentes; la fenêtre dit s'il en reste d'autres sur le disque, des deux sortes. Les copies héritées de Duo 0.4 comptent comme des parties. Une partie rangée garde sa fiche tant que son fichier est là, même reprise puis dépassée; si elle est plus avancée que la courante, la liste le dit et la met en tête. Seules les révisions de Duo 0.4 que sa tête ne citait déjà plus n'ont pas de fiche: leur nom et leur format sont inconnus, elles se récupèrent avec le studio, Duo fermé. Une copie tenue par un autre programme garde sa ligne, avec cette mention.

**Une tête qui n'a pas pu s'écrire ne coûte rien.** Une révision que la tête ne cite pas ne s'efface jamais: elle va dans `anciennes/`. Seule s'efface une sauvegarde précédente que la tête d'avant citait et que la nouvelle évince. Une révision reçue de l'autre machine et pas encore citée est marquée dans `recues/`: elle reste où elle est et ne passe pas pour une sauvegarde retrouvée. La fiche s'écrit avant la révision; disque plein, rien d'autre ne s'écrit, car une révision sans fiche ne se proposerait plus (si seul le dossier des fiches est tenu, la partie s'enregistre quand même). Rangée, une retrouvée garde sa marque (`lost`) et se propose tant que la partie n'a pas avancé sans elle: sa fiche retient la tête dont elle est la suite (`follows`), car un choix ou une reprise change le numéro de la tête sans que personne n'ait joué. Laissée par l'hôte, elle compte parmi les parties mises de côté. À la première ouverture après Duo 0.4, qui n'écrivait pas de fiche, une révision dont le fichier est postérieur à celui de la courante, même de quelques secondes, reçoit la sienne, sans nom (« Sauvegarde sans nom », le même avant et après sa reprise) et à la date de son fichier (rien si le dossier a été recopié: ses dates ne valent plus rien). **Une date seule ne bloque rien et n'affirme rien**: l'horloge a pu être fausse un soir. Cette sauvegarde (`dated`) se montre donc aux deux à côté de la partie proposée, avec ce que Duo sait des deux (nom, date, avancement), sans être dite plus récente, et le départ reste libre: sans choix, la partie proposée continue. Entre les sauvegardes d'ici, l'ordre vient d'un rang d'écriture gardé dans la fiche (`order`), jamais de l'horloge: une retrouvée laissée n'en cache pas une écrite après elle. Une retrouvée datée d'avant la partie dont elle est la suite se choisit toujours avant le départ, mais aucune des deux n'est dite plus récente. Quand l'hôte reprend une retrouvée, celles écrites avant elle à la suite de la même tête sont réglées (`settled`): s'il revient à la partie d'avant, rien ne se redemande, et toutes restent dans la liste. Celles de Duo 0.4 n'ont pas de rang: aucune n'en règle une autre, et la liste les montre toutes (trente au plus). L'hôte la mesure à sa propre tête: une copie en retard en face ne passe pas pour une nouveauté, et un « C'est parti » donné avant la note est retiré. Quand une sauvegarde retrouvée est plus récente que la courante, le départ attend que l'hôte ait choisi entre les deux, nommées et datées; celle qu'il laisse est retenue (`keptOver`) et ne se redemande pas. « Jouer sans elle » vaut pour la partie d'en face qui n'arrive pas, pas pour une retrouvée d'ici: elle se montre alors même si celle d'en face porte un numéro plus grand, et l'hôte peut encore réessayer ou attendre. Sur l'ordinateur de celui qui rejoint, elle se dit aux deux (message `slot`: nom, date, avancement, jamais les octets, et seulement si elle est à ces deux joueurs): pour la reprendre, c'est à lui d'héberger. Faite avec un tiers quand la partie en cours est commune, elle n'arrête personne: elle est dans la liste, avec sa mention. Limite: une sauvegarde de Duo 0.4 sans fiche prend le format de sa tête, faux si le jeu a été mis à jour entre les deux; le jeu la refuse alors, sans rien effacer. Le lancement ne refuse que ce que le salon montre et propose: une fois accepté de jouer sans la partie d'en face, c'est la retrouvée qui s'affiche. Un fichier de sauvegarde sans tête ni fiche se dit « illisible », jamais « aucune partie ».

Le passage à `duos/<duoId>/` et le rattachement d'une machine remplacée (ADR 0009, points 1 et 9) restent à faire.

### 2. Comment elle passe d'une machine à l'autre

Type de message `save` de la liaison: `compare`, `head`, `compared`, `want`, `part`, `missing`, `have`, `unread`, `busy`, `elsewhere`, `without`, `slot`, `trouble`, `exit`. `compare` porte un numéro, que `compared` rend: la réponse à une comparaison abandonnée ne clôt pas la suivante.

- À chaque connexion, chaque machine demande à l'autre ses têtes. Après chaque écriture, l'hôte envoie la sienne.
- Celle à qui il manque une révision la demande morceau par morceau (gzip, base64, taille annoncée vérifiée). La révision n'est rangée qu'entière et son empreinte vérifiée; la tête ne change qu'après.
- Une partie jouée avec quelqu'un d'autre ne sort pas de la machine: `members` fait foi. Pour une sauvegarde de Duo 0.4, qui ne le dit pas, Duo cherche l'identifiant des deux machines dans les octets (le jeu les enregistre). Ses copies précédentes gardent leurs joueurs inconnus, car 0.4 empilait aussi les parties d'un autre duo: elles ne sortent pas, et celle qu'on reprend passe le même contrôle avant d'être annoncée.
- Le salon attend la fin de la comparaison avant « C'est parti ». Si une version plus avancée arrive pendant le lancement, l'hôte l'attend avant de charger (60 s au plus, puis retour au salon; un transfert qui n'avance plus abandonne au bout de 12 s).
- **Un silence n'est pas un Duo trop ancien.** La version de l'autre Duo est connue dès la poignée de main: avant la 0.4.1, il ne partage rien et le salon le dit; à partir d'elle, il doit répondre. S'il se tait 20 s, le salon dit que la comparaison n'a pas abouti, garde le départ, et propose « Réessayer » ou de jouer sans elle. Un travail long (premier rangement, disque lent) se dit toutes les 2 s (`busy`, une minute au plus). La tête part avant le rangement des anciennes révisions. Une comparaison relancée d'un côté ne perd pas la réponse due à l'autre.
- Une partie plus avancée qui n'a pas pu arriver chez l'hôte (transfert arrêté, disque plein, dossier bloqué, partie trop grosse) se dit aux deux joueurs, avec « Réessayer », y compris quand l'hôte a une partie jouée avec un autre duo. Même règle quand l'autre machine n'arrive pas à lire sa propre sauvegarde (`unread`). Le départ est bloqué tant que l'hôte n'a pas choisi, dans une fenêtre de confirmation, de jouer sans elle. L'accord vaut pour ce manque seulement: il survit à un hoquet du lien, pas à « Réessayer », au départ de l'autre, ni à une autre cause; l'invité l'apprend (`without`), repasse à « Pas encore », et l'hôte peut y renoncer. Il tombe aussi à la fermeture du salon et au départ de l'invité. La partie laissée reste alors en copie sur les deux machines dès que l'échange aboutit. À la fermeture, Duo laisse 3 s au plus à l'autre machine pour recevoir la dernière sauvegarde.
- Une fois la sauvegarde chargée, la tête de l'hôte ne change plus que par la partie: ce qui arrive est comparé à la fin.

- **« C'est parti » vaut pour une partie connue.** L'invitation dit ce que l'hôte propose (partie nommée, ou neuve). Rejoindre vaut accord, sauf si l'hôte avait fait un choix avant l'arrivée de l'invité. Le « C'est parti » de l'invité dit quelle partie il avait sous les yeux (`seen`, facultatif: Duo 0.4 l'ignore); s'il croise un changement, il ne compte pas. Quand Duo change lui-même la partie proposée et annule un « C'est parti », les deux joueurs lisent laquelle continue.
- Une révision que l'autre ne peut plus lire se dit abîmée (`missing.damaged`): le salon n'y promet pas un exemplaire qui n'existe pas.

### 3. Deux copies différentes

Règle de l'ADR 0009, point 7: celle qui descend de l'autre l'emporte, sans rien dire; si aucune ne descend de l'autre, le plus grand numéro de révision gagne (à égalité, la plus petite empreinte), l'autre est mise de côté sur les deux machines, et le salon le dit. Quand chacune cite l'autre (une copie reprise entre-temps), le numéro départage. Une copie reprise exprès n'est pas annulée par une partie qui en descend sans connaître ce choix. Une écriture prend toujours un numéro supérieur à celui connu en face: la partie jouée ce soir l'emporte sur une copie qu'on n'a pas pu aller chercher. Ce numéro est retenu même quand la partie n'arrive pas, et chaque réponse `have` le rappelle. Quand il est inconnu ou faux, le numéro ne suffit plus: une soirée jouée exprès sans la partie d'en face porte sa date (`over`), et la dernière de ces soirées l'emporte. C'est le seul endroit où des horloges se comparent. La date est prise dans la plus avancée des deux horloges, et toujours après celle des soirées de cette sorte déjà connues. Si elles avaient plus de six heures d'écart, elle ne suffit plus: deux soirées de cette sorte se montrent aux joueurs, qui choisissent.

**Ce que personne n'a pu lire n'entre pas dans la lignée.** Si la sauvegarde courante est abîmée ici, ce qu'on écrit ensuite n'en est pas la suite: son exemplaire sain, sur l'autre ordinateur, est une autre partie, mise de côté et dite, jamais avalée.

L'avis se lit dans la tête, pas en mémoire: il se dit encore si Duo est relancé avant l'ouverture du salon, et s'efface une fois la partie lancée (`seenConflicts` des réglages de la machine). Quand la partie écartée n'est pas arrivée ici, il dit sur quel ordinateur elle est, avec « Réessayer ».

**Première rencontre de deux parties de Duo 0.4.** Leurs numéros comptent les écritures de chaque machine: ils ne disent ni laquelle est récente, ni laquelle est avancée. Si les deux têtes sont `alone` et sans lien, Duo ne tranche pas: le départ est gardé, les deux salons montrent les deux parties (lieu et jour donnés par le jeu, avancement, dernière sauvegarde, durée de la dernière séance quand l'historique la connaît), et l'hôte choisit, à la souris ou au clavier. L'autre est mise de côté sur les deux machines.

**Ne pas confondre deux parties.** Les sauvegardes précédentes d'une partie écartée ne rejoignent pas celles de la partie qui continue, et une partie abîmée ne retombe jamais sur celles d'une autre. Si la courante est abîmée et que l'autre ordinateur a une autre partie, la précédente d'ici continue. Si une autre partie prend la place entre « C'est parti » et le chargement, rien ne se lance: retour au salon, qui le dit.

**Partie faite avec un autre ordinateur** (PC remplacé, dossier de Duo refait). Elle ne sort pas de sa machine, mais les deux salons disent où elle est (`elsewhere`) et qui doit héberger pour la continuer, avant qu'une partie neuve ne commence. Si une partie des deux joueurs présents prend sa place, les deux salons le disent aussi. Reprise exprès, elle garde la sienne.

### 4. Partie neuve et reprise d'une copie

« Nouvelle partie » demande confirmation quand une partie existe, et la reprise d'une copie aussi, par son nom. L'ancienne est mise de côté à la première écriture de la neuve. L'hôte reprend n'importe quelle copie depuis le salon (« Reprendre une autre sauvegarde »; à l'écran, « version » ne désigne que le jeu ou Duo, et « copie » que la partie recopiée sur l'autre ordinateur); la partie en cours est mise de côté à son tour. C'est le bouton « Restaurer » que l'ADR 0009 laissait à décider.

Une sauvegarde illisible fait revenir à la précédente ou à la copie de l'autre machine, et c'est dit. Si les joueurs commencent alors une partie neuve, c'est la précédente, celle qu'ils ont vue, qui est mise de côté. Une sauvegarde écrite par une version plus récente du jeu bloque le départ tant que le jeu n'est pas à jour.

**Remplace un point de l'ADR 0017**: après un refus du jeu, on n'écrit plus par-dessus. Le jeu appelle `duo.saves.refuse(message)`, Duo ramène au salon. Face à un Duo 0.4, le jeu commence une partie neuve, annoncée comme non enregistrée aux deux joueurs, au départ et à chaque pause. Exception connue: un contenu qui n'est pas du JSON, dans Duo 0.4, passe pour « pas de sauvegarde »; une partie neuve s'enregistre alors par-dessus, sans avis. Cas théorique (seul un défaut d'écriture d'origine le produit), et Duo 0.4 n'efface aucune révision.

### 5. Échec d'écriture

La cause (disque plein, dossier bloqué, partie trop grosse, autre) s'affiche en bandeau par-dessus le jeu, reste sur l'écran de pause jusqu'à la prochaine écriture réussie, et sur l'écran de fin. « Progression enregistrée » n'apparaît que si la sauvegarde **de sortie** est écrite. Le SDK remonte aussi les échecs qui n'atteignent jamais Duo (`saveFailed`).

**Les deux joueurs le lisent.** L'hôte envoie l'échec et le retour à la normale (`trouble`), puis le sort de la sauvegarde de sortie (`exit`): l'invité a le même bandeau, le même rappel en pause, et un écran de fin qui dit vrai. Chez l'invité, la panne de l'hôte passe devant celle de sa propre copie; les deux se suivent séparément, et le bandeau revient quand la panne montrée change. À chaque retour du lien, l'hôte redit où il en est, même quand tout va bien. Si l'un des deux Duo est ancien, c'est le jeu qui porte l'échec à l'invité (canal 10, message `failed`).

**La dernière sauvegarde d'une soirée a un sort, et un seul.** En attente, enregistrée, perdue, ou non confirmée (l'hôte n'a rien dit à temps). L'écran de fin et l'avis de plantage le montrent de la même façon, avec l'heure de la dernière sauvegarde réussie, ou « Rien n'a été enregistré pendant cette séance ». Si elle est perdue et qu'aucun écran ne l'a dit (écran fermé avant la réponse, Duo quitté), une fenêtre le dit aux deux, au besoin au lancement suivant: `unsavedEnd` des réglages de la machine, posé au début de la fermeture et gardé jusqu'à sa lecture. Au lancement, l'hôte vérifie sur son disque une issue restée inconnue (la tête a-t-elle changé depuis la fermeture ?), et redit la dernière fin perdue à chaque connexion (`lastLostExit`), même s'il l'a lue; l'invité attend que l'hôte la lui redise, et ne s'alarme pas d'ici là. Après un arrêt brutal (batterie, Duo tué), le marqueur de partie en cours fait dire la même chose à l'hôte au lancement suivant, et l'invité lit tout de suite que l'hôte a disparu. Coupée pendant une pause déjà enregistrée, la soirée est entière: l'hôte ne lit rien, et l'invité est rassuré à la connexion. Si la sauvegarde perdue est retrouvée et reprise, l'avis est retiré, chez l'invité aussi. Limite: sur un disque plein ou muet, cette note elle-même peut ne pas s'écrire.

**Un disque qui ne répond jamais** n'est ni une réussite ni une erreur. Au bout de 10 s, une écriture est dite en échec (cause `stuck`), et l'avis s'efface si elle aboutit plus tard; une lecture au lancement ramène au salon, qui garde le départ tant que le disque n'a pas répondu et le dit aux deux joueurs (`slot`). Les réglages du jeu ne retiennent pas le départ: sans réponse, il part avec les siens, et le joueur le lit en jeu et en pause. Ce qu'il n'a pas lu n'est pas recouvert, même à l'intérieur d'une clé: un jeu y range tout un onglet, donc les champs du disque l'emportent. Un réglage changé ce soir-là peut ne pas être gardé. Une demande faite pendant ce temps est refusée, pas mise en attente. Une reprise ou un choix retardé n'est ni fait ni refusé: le salon le dit, et l'aboutissement se dit aussi. Une réception qui n'avance plus depuis 30 s est dite au salon, et « Réessayer » repart de zéro. La file de l'emplacement, elle, attend toujours: deux écritures mêlées seraient pires. Si cela dure, relancer Duo: le bandeau et la pause disent de quelle sauvegarde on repartira, et les fenêtres « Arrêter » et « Quitter » ne promettent plus d'enregistrement. Si l'écriture lente a fini par aboutir, le disque est lent et non mort: les suivantes de la même partie ont une minute avant l'alerte, sauf celle de sortie.

### 6. Score cumulé

**La règle active est celle du cahier validé** (`finished`: une séance interrompue ne compte pas) tant que le client n'a pas répondu. Les puces ci-dessous décrivent la **proposition** du manager (`played`), prête et testée. Fonction pure de l'historique commun, dans le salon, par jeu: nombre de séances, temps de jeu ensemble, et somme, libellé par libellé, des statistiques de séance dont la valeur est un nombre entier. Pour La Petite Ligne: jours vécus, étapes de quête franchies, entrées de collection ajoutées. Le jeu ne fournit rien de plus que `results.provideSummary` (SDK 1.2), donc les séances déjà jouées comptent.

- **Une séance compte dès qu'elle a duré 5 minutes**, quelle que soit sa fin: la partie enregistrée a avancé même si la soirée finit par une coupure. « Interrompue » reste une mention sur sa ligne. Le nombre de séances trop courtes est affiché.
- Un jeu `match` garde la règle de l'ADR 0009: une partie interrompue n'a pas de vainqueur et ne compte pas.
- L'avancement n'est pas un total: il se dit à côté de la partie proposée, comme son état.

- Si le jeu plante, les nombres de la séance sont ceux de sa dernière sauvegarde (`sessionProgress`): exactement ce que la partie reprise contient, donc rien n'est perdu ni compté deux fois. Même chose si le jeu ne répond pas à l'arrêt, ou si sa sauvegarde de sortie échoue. Un jeu d'avant le pont 1.3 ne donne ses nombres qu'à la fin: s'il plante, ils manquent; si sa seule sauvegarde de sortie échoue, ils sont gardés, à une sauvegarde automatique près.

**Cette proposition contredit le cahier validé** (F08, Q5, H-11, CA-PF-062). Elle tient en un réglage, `SCORE_RULES.sessions` (`data/score.ts`), testé dans les deux sens: `played` (la proposition ci-dessus) ou `finished` (le cahier: une séance interrompue ne compte pas). Les textes du salon suivent le réglage.

Si le client dit **non**: rien à changer dans le code; retirer d'ici la première puce et cette liste.

Si le client dit **oui**: passer `SCORE_RULES.sessions` à `played`, et ajouter au journal des versions que les séances comptent dès 5 minutes. Amendements à appliquer tels quels par le manager:

- `docs/plateforme/cahier-des-charges.md`, F08, dernière phrase: « Une partie interrompue (plantage, abandon) est inscrite « interrompue », sans effet sur le score cumulé. » devient « Une partie interrompue (plantage, abandon) est inscrite « interrompue », sans effet sur les victoires. Pour un jeu sans fin de partie, une séance compte dans le score cumulé dès qu'elle a duré 5 minutes, quelle que soit sa fin. »
- Même fichier, Q5, colonne de la décision: « inscrites « interrompues » (F08) » devient « inscrites « interrompues » (F08); amendé: une séance d'au moins 5 minutes compte dans le score cumulé, quelle que soit sa fin », avec une ligne à l'historique du cahier (date de l'accord, « F08 et Q5: séances interrompues comptées dès 5 minutes », client).
- `docs/plateforme/criteres-acceptation.md`, H-11: « sans compter dans les scores » devient « sans compter dans les scores d'un jeu avec fin de partie; une séance d'un jeu sans fin de partie compte dès 5 minutes, quelle que soit sa fin ».
- Même fichier, CA-PF-062, « alors »: « les deux figurent avec le résultat « interrompue » et leur durée jouée, et ne changent pas le score cumulé. » devient « les deux figurent avec le résultat « interrompue » et leur durée jouée. Pour un jeu avec fin de partie, elles ne changent pas le score cumulé; pour un jeu sans fin de partie, chacune y compte si elle a duré au moins 5 minutes. »
- `docs/plateforme/architecture.md`, section des scores: « Les parties interrompues ne comptent pour rien dans le score; l'historique les affiche. » devient « Les parties interrompues d'un jeu avec fin de partie ne comptent pour rien dans le score; une séance compte dès 5 minutes, quelle que soit sa fin; l'historique les affiche. » Tableau de la même page, ligne F09: « parties interrompues exclues » devient « parties interrompues exclues, séances comptées dès 5 minutes ».
- ADR 0009, point 10: l'amendement y est déjà inscrit comme proposé; remplacer « proposé » par la date de l'accord.

Un jeu qui veut montrer un nombre sans qu'il s'additionne l'écrit avec son unité.

### 7. Historique commun et fin de séance

L'historique est **répliqué**: union des identifiants de séance (`h-list`, `h-refs`, `h-want`, `h-entries`, par le même type de message que les sauvegardes, `data/history-sync.ts`). Deux personnes dans la même pièce lisent le même écran.

- L'échange a lieu à chaque connexion, après les sauvegardes, puis dès qu'une séance s'inscrit; si le lien revient en pleine partie, il attend la fin. Chaque machine lit son historique du disque une seule fois.
- Deux inscriptions de la même séance se complètent par une règle qui donne le même résultat des deux côtés: la fin la mieux connue, puis, à fin égale, celle de l'hôte (raison, durée, date de son horloge); le résumé le plus complet. La place (hôte ou invité) reste celle de chaque machine.
- Bornes: entrée validée par schéma, jeu installé, 5000 séances par jeu, 7 jours de durée, pas de date à plus d'un jour dans le futur, écart d'horloge entre les deux machines compris (mesuré par la liaison), 40 entrées par message. Une entrée écartée est dite au journal: c'est le plus souvent l'horloge d'une des machines qui est fausse, et la séance revient une fois l'heure remise. Une séance datée du futur se classe à la date où cette machine l'a inscrite: elle ne cache pas les soirées suivantes.
- `members` dit entre quelles machines la séance a eu lieu. Une séance avec un autre ordinateur ne sort pas, mais **reste affichée et comptée** chez celui qui l'a, avec la mention « Avec un autre ordinateur ».
- **Identifiant de machine changé** (ordinateur remplacé, dossier de données refait): vu de l'ordinateur resté intact, son ancien partenaire est « un autre ordinateur ». Rien ne disparaît chez lui, et l'écart avec l'écran de l'autre est expliqué par la mention. Les séances que l'autre connaît encore lui sont rattachées d'elles-mêmes (il cite leur numéro). Le rattachement des autres, et de la partie elle-même, sera proposé plus tard (ADR 0009, point 9).
- Une séance de Duo 0.4, qui ne dit pas avec qui, reçoit les joueurs de la sauvegarde 0.4 du même jeu, au moment où Duo les reconnaît. Si 0.4 avait servi avec deux personnes différentes pour ce jeu, les séances sont toutes attribuées à la dernière: 0.4 n'a rien gardé qui permette de les distinguer.

**Quitter Duo est une façon ordinaire de finir la soirée.** La croix et Cmd+Q, chez l'hôte comme chez l'invité, passent par la même fin que « Retour au salon » (sauvegarde de sortie, résumé, inscription chez les deux) avant de couper la liaison; l'invité qui ferme juste après la fin attend de même la sauvegarde de sortie de l'hôte (5 s au plus); Duo affiche « Duo enregistre et se ferme » pendant ces quelques secondes, et une seconde fermeture attend la même fin. Pour un arrêt brutal, un marqueur local de partie en cours (`historique-local/en-cours.json`, réécrit au départ, à chaque pause et toutes les 30 s) devient une séance interrompue au lancement suivant.

L'hôte dit à l'invité ce qu'est devenue la sauvegarde de sortie (`exit`, après l'envoi de sa tête): l'invité n'attend ni moins, ni pour rien face à un Duo 0.4.

- **Plafond.** La fermeture dure 20 s au plus, quoi que fasse le disque; l'écran l'annonce. Les délais sont dans `config/delais.ts`.
- **Arrêt du système.** Windows prévient la fenêtre (`query-session-end`), macOS l'application (`shutdown`): s'il reste quelque chose à ranger, Duo demande un délai et tente la même fin, sans question, en 4,5 s au plus. Windows propose de forcer l'arrêt d'une application qui le retient plus de 5 s.
- **Veille.** Le capot fermé n'est pas du jeu: le compteur s'arrête et la partie se met en pause à la mise en veille. En filet, un battement toutes les 30 s: un écart de plus de 90 s entre deux battements ne compte pas, chez l'hôte comme chez l'invité.

### 8. Réglages gardés par un jeu

`duo.storage` a les méthodes de `localStorage` et vit dans `<userData>/reglages-des-jeux/<jeu>.json`, par machine, jamais répliqué: 32 clés, 64 Kio. Si le fichier était illisible au lancement, il est relu et complété avant la première écriture, jamais remplacé à l'aveugle. Face à Duo 0.4, il se rabat sur le stockage de la page.

### 9. Pont 1.3

Ajouts: `init.storage`, `storageWrite`, `saveFailed`, `saveRefused`, `sessionProgress`. Mineure du pont, comme le veut l'ADR 0005, point 6: `init.storage` n'est envoyé qu'à un jeu qui annonce 1.3, les messages neufs qu'à une plateforme 1.3.

| Duo                            | Jeu               | Résultat                                                                                                     |
| ------------------------------ | ----------------- | ------------------------------------------------------------------------------------------------------------ |
| neuf                           | 0.24.0 (pont 1.2) | tourne; copie, confirmation et score marchent (côté Duo)                                                     |
| 0.4 (pont 1.1)                 | neuf (pont 1.3)   | tourne; réglages gardés le temps d'une partie, échec dit par le jeu, pas de copie                            |
| neuf d'un côté, 0.4 de l'autre |                   | on joue; la partie et l'historique ne se partagent pas, et le salon du Duo neuf le dit, qu'il héberge ou non |

### 10. Rester lisible par Duo 0.4.0

La 0.4.0 publiée jette en entier un message dont une valeur lui est inconnue, et met de côté comme abîmé un fichier d'historique dans le même cas. Donc aucune valeur neuve dans un champ qu'elle connaît:

- sur le réseau, l'arrêt pendant une coupure part comme `stopped` avec `detail: "cut"`, et la partie que l'hôte n'a pas pu reprendre comme `load-failed` avec `detail: "save"`; la 0.4.0 ignore `detail`;
- dans l'historique, l'arrêt pendant une coupure s'écrit `stopped` avec `cut: true`.

`tests/unit/compat-duo-0-4-0.test.ts` passe chaque état et chaque intention émis au schéma de la 0.4.0, recopié sans retouche.

### 11. Publication

- Cette version de l'application porte le pont 1.3: elle s'appelle **0.5.0**, jamais 0.4.1 (la 0.4.0 publiée est au pont 1.1). La section [0.4.1] du journal des versions, jamais publiée, est à fondre dans [0.5.0] ce jour-là.
- Elle sort **avant** le jeu qui se sert du pont 1.3, et s'installe sur les deux ordinateurs le même jour.
- `outils/preparer-release.mjs` refuse de publier ce code sous un numéro inférieur à 0.5.0.

## Conséquences

- Les deux ordinateurs doivent avoir le Duo neuf pour partager la partie.
- Un arrêt brutal peut faire perdre jusqu'à 30 s de durée à la séance; la partie, elle, en est à sa dernière sauvegarde.
- La première rencontre après la mise à jour peut révéler deux parties différentes: les joueurs choisissent (point 3), rien n'est effacé.
- Une sauvegarde de Duo 0.4 qui n'enregistre pas les identifiants des machines est partagée avec le premier Duo rencontré.

- Un jeu d'avant le pont 1.3 (0.24.0) ne sait pas rendre une sauvegarde qu'il refuse: il commence une partie neuve qui avance dans la même lignée. Duo reconnaît la ligne que ces jeux écrivent au journal (« sauvegarde non reprise », « sauvegarde illisible ») et range la partie refusée à part (point 1), chez les deux. La ligne n'est écoutée que d'un jeu d'avant le pont 1.3, au chargement, une fois.

### À vérifier

- Sur les deux vraies machines: durée de la comparaison en Wi-Fi, écriture sous Microsoft Defender, fermeture de Duo juste après la séance, et en pleine partie depuis chaque place.
- Arrêt de Windows et du Mac en pleine partie, depuis chaque place: la séance s'inscrit et la partie est enregistrée; à défaut, elle apparaît « interrompue » au lancement suivant. Le délai réellement laissé par le système n'a pas pu être mesuré ici.
- Capot du Mac fermé une heure en pleine partie: la durée inscrite ne compte pas cette heure.
- Transfert d'une partie de 20 Mo (H-16) en Wi-Fi: environ 50 allers-retours une fois compressée, non mesuré.
