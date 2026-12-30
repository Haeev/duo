# Réseau (lot L1)

ADR 0007, 0019 et 0020. L'hôte fait autorité; l'invité affiche les autres derrière un coussin de gigue et prédit son propre déplacement et le début de ses gestes.

| Fichier             | Rôle                                                                                                                                 |
| ------------------- | ------------------------------------------------------------------------------------------------------------------------------------ |
| `canaux.ts` (L0)    | canaux, schémas des messages, budgets de taille                                                                                      |
| `tranches.ts`       | de l'état aux messages                                                                                                               |
| `hote.ts`           | pas, envois par tranche (« joueurs » au pas même, « lieu » tous les 6 pas, progression tous les 15), bascule de lieu, reprise        |
| `par-cles.ts`       | état envoyé par différences et par morceaux, une clé par entité, sans rien connaître du contenu (M3)                                 |
| `etat-lieu.ts`      | l'état lent du lieu par `par-cles.ts`, sur le canal fiable 5 (morceaux de 16 Kio au plus)                                            |
| `file-commandes.ts` | file des commandes de l'invité chez l'hôte: coussin, rattrapage, commande devinée (2 au plus)                                        |
| `progression.ts`    | la progression par `par-cles.ts`, sur le canal fiable 8: tous ses champs, sans liste écrite à la main                                |
| `invite.ts`         | état reçu (`world()`), état à afficher (`render(now, alpha)`), geste prédit, bascule, reprise                                        |
| `interpolation.ts`  | coussin de gigue (95e centile du retard observé, 2 à 10 pas) et interpolation                                                        |
| `prediction.ts`     | contrat `Predictor` que fournit la simulation, prédiction du déplacement et réconciliation                                           |
| `reglages.ts`       | valeurs du réseau                                                                                                                    |
| `compatibilite.ts`  | carte d'identité échangée sur le canal 9 (version, protocole, empreinte des schémas et de la fabrication); un écart arrête la partie |
| `garde.ts`          | validation des messages reçus par le jeu: chaque refus est compté, journalisé (le premier par canal) et signalé une fois au joueur   |

Compatibilité (ADR 0006, MA2 de la revue du 2026-11-11): le schéma de la carte et le canal 9 ne changent jamais. Pour un changement incompatible que les schémas ne voient pas (sens d'un champ, ordre des habitants du canal rapide), incrémenter `NET_PROTOCOL`. Un pair muet au bout de `COMPAT_WAIT_STEPS` pas (3 s) a un jeu d'avant la vérification: il est désigné comme le plus ancien. L'hôte peut jouer un aller-retour de pas avant la réponse, puis s'arrête; l'invité ne se déclare pas prêt.

## Ce que la simulation (L2) branche

- `Predictor` (`prediction.ts`): `canWalk`, `walk`, `gesture`, fonctions pures qui ne lisent que l'état connu de l'invité. L'hôte appelle les mêmes dans son pas. Passé à `createGuest(content, net, member, { predictor })`.
- `session.ts`: `host.resume()` et `guest.resume()` sur l'événement `resume` de la plateforme; le rendu de l'invité lit `guest.render(now, alpha)` (même horloge que l'option `now`), pas `world()`.
- Pause de la plateforme (Échap, liaison perdue): `host.pause(reason)` applique la règle des coupures (`GameSystem.interrupt`, cause `pause`) et envoie les annulations; `guest.pause(reason)` prévient l'interface de l'invité (`session_paused`, événement local jamais transmis). `session.paused()` gèle les horloges de l'interface (`main.ts`). À la reprise, l'invité garde son état assemblé: l'envoi complet de l'hôte peut arriver avant son signal comme après. Tableau par activité: `docs/jeux/jeu-1/refonte/reconnexion-activites.md`.
- Voyage: `onPlaceSwitch` des deux côtés au pas du changement de `common.place`; la machine charge le lieu puis envoie l'intention `place_loaded`.

## Ce que l'invité voit: tout ce que l'hôte possède (2026-11-11)

Règle: l'état connu de l'invité (`guest.world()`) est égal à celui de l'hôte, champ pour champ. Les seuls écarts voulus sont écrits dans `tests/reseau-etat-partage.test.ts` (`LOCAL` et `sharedView`), chacun avec sa raison: le générateur aléatoire (`rng`), les lieux autres que le lieu courant (ADR 0018), la position des habitants arrondie au centième.

| Morceau de l'état                                             | Par où                       | Quand                                                                       |
| ------------------------------------------------------------- | ---------------------------- | --------------------------------------------------------------------------- |
| `tick`, `minutes`, corps, jauges, endurance, habitants        | canal rapide 2               | à chaque pas                                                                |
| `common` (coffre commun, histoire, voyage, météo) et `seed`   | canal 1, tranche entière     | au pas du changement, rappel toutes les 5 s                                 |
| `players` (sac, bourse, tenue, geste, cran d'aide...)         | canal 4, tranche entière     | au pas du changement, rappel toutes les 5 s                                 |
| `progress` (mémoire, amitiés, quêtes, album, prix...)         | canal 8, différences par clé | 15 pas au plus après le changement; complète: départ, reprise, filet        |
| lieu courant (meubles, logement, pêche, véhicules, commerces) | canal 5, différences par clé | 6 pas au plus après le changement; complète: départ, reprise, voyage, filet |

Pendant un trajet, « commun » ne dit rien du lieu quitté (QF02): ni les annonces de demain (recalculées au pas de la descente), ni la scène, ni la rame, qui partiraient en toutes lettres. Le pire d'un trajet passe de 1 189 à 514 octets (`tests/tailles.test.ts`), et l'invité retrouve l'état de l'hôte à l'arrivée (`tests/reseau-trajet.test.ts`).

Les scènes rangées du lieu partent toutes, un nombre chacune (QF01): le carnet de l'invité dit la même chose que celui de l'hôte, et « commun » reste à 855 octets au pire. Limite acceptée: elles ne partent ni sur le quai une fois que l'un est monté, ni pendant le trajet; l'écart de carnet demeure jusqu'à l'arrivée ou à la descente du marchepied. Une scène rangée dans un autre lieu ne part pas non plus.

Aucune de ces étapes ne nomme les champs: un champ ajouté à un schéma de `src/etat/` est transmis sans rien coder ici (`slowOf` et `slowOfPlace` retirent seulement ce qui part sur le canal rapide; `progression.ts` lit la forme de `ProgressSchema`). Le test `reseau-etat-partage` le garantit de deux façons: l'égalité après un scénario qui touche chaque sous-système, et la couverture (tout champ déclaré dans `WorldSchema` doit recevoir une valeur dans `fillEverything`, sinon le test échoue et nomme le champ).

Trois trous fermés ce jour-là, à ne pas rouvrir:

- `progress.album` (carnet des collections, airs appris) ne partait jamais: `progression.ts` tenait une liste de champs écrite à la main, où il manquait.
- Le record d'une prise disparaissait à chaque validation (réception chez l'invité, mais aussi relecture de la sauvegarde chez l'hôte): `FindSchema` était une union de deux `v.tuple`, et `v.tuple` coupe un tableau trop long au lieu de le refuser. Pour deux formes de longueurs différentes: `v.strictTuple`.
- La graine de la partie n'était pas transmise (l'invité avait 0): le besoin du jour des boutiques, tiré de la graine, n'était pas le même sur les deux machines.

Ce qui reste hors de l'état, donc hors de cette garantie: les activités en cours tenues dans la mémoire de l'hôte (récital, ouvrage à l'établi, sonnerie de la cloche), que l'invité suit par les événements. Un invité qui revient au milieu de l'une d'elles ne la retrouve pas.

Suites de quêtes: à l'envoi (`progressDoc` avec le contenu), les étapes franchies (`passed`) et les mains (`work`) partent par leur rang dans la fiche, une étape et ses mains en un seul nombre (`rang * 4 + mains`). Un plat, une étape que la fiche n'a plus, une suite dont le lieu n'est pas ouvert ou pas chargé gardent leur nom. L'invité garde la forme reçue et la déplie quand les fiches des lieux ouverts sont là. L'état et la sauvegarde ne changent pas. `NET_PROTOCOL` 3. Tests: `tests/progression-envoyee.test.ts`.

Progression, détail: `album` est un objet à champs fixes (`f`, `h`); il s'aplatit en chemins (`album.f`, `album.h`) pour qu'une prise de plus parte seule (192 octets) et non avec tout l'album (7,2 Ko au pire des 98 entrées). La progression ne repart complète qu'au filet (`NET_SETTINGS.progress.fullEveryTicks`, 30 s), comme le lieu: avant, elle repartait entière toutes les 5 s.

## État lent du lieu: par différences et par morceaux (mission M3)

L'état lent du lieu courant (`PlaceSlow`: meubles, sol, meubles posés, habitants, commerces...) ne part plus en tranche entière sur le canal 6, désormais libre: au pire d'Aubrune il pèse 68 Ko. Il part sur le canal 5, fiable, en révisions:

- **Complète** (`base: -1`) au départ, à la reprise de la liaison, au changement de lieu, quand une liste a changé d'ordre, quand la différence pèse plus de la moitié de l'état, et au filet de sécurité (`NET_SETTINGS.place.fullEveryTicks`, 30 s).
- **Différence** sinon, au plus tous les 6 pas et seulement si `revisions.place` a changé: seules les entités modifiées, ajoutées ou retirées partent.
- Midi pile: dès que les mains d'un joueur changent dans le service (`SERVICE_HANDS`: travail, port, choix aux flèches, postes, échange, étoile, tickets), le lieu part au pas même au lieu d'attendre ses 6 pas. Sans cela, l'invité perdait ses appuis jusqu'à 0,17 s après la fin d'un geste. Sur 90 s de service joué par deux robots: retard au pire 0 pas au lieu de 5, 654 octets par seconde au lieu de 653 (`tests/service-au-pas-meme.test.ts`).
- Chaque révision est découpée en morceaux d'environ 12 Ko (16 Kio au plus): aucun message ne déborde, quel que soit le lieu.
- Chez l'invité, l'état n'est publié qu'une fois la révision entière reçue et validée par `PlaceSlowSchema`; un morceau en double ou une révision déjà appliquée est sans effet (idempotent), une différence orpheline attend la prochaine complète.

Mesures (`tests/etat-lieu.test.ts`): 7 morceaux de 12,2 Ko au plus pour l'état au pire d'Aubrune; une minute chargée (deux cueillettes, une vente, un objet au sol et 8 habitants qui changent chaque seconde, réassort des 400 meubles à la 30e seconde) coûte 5,3 Ko/s sur le canal 5. Pas de filtrage par distance pour l'état lent: le gain serait faible et il créerait des écarts à l'approche.

### Ajouter de l'état par lieu à un nouveau système (règle des gabarits, côté réseau)

Rien à coder dans le réseau. Le système:

1. déclare son champ dans `placeSlow` de `src/etat/lieu.ts`, en `v.exactOptional(...)` (les sauvegardes et les lieux existants restent valides);
2. l'écrit dans l'état du lieu et appelle `touch` (ou `revisions.place += 1`) quand il change.

`slowOfPlace` emporte tous les champs du lieu (seule la position des habitants en est retirée: elle part sur le canal rapide), et `par-cles.ts` choisit la façon de transmettre selon la forme de la valeur:

| Forme du champ                                    | Transmis                                                     |
| ------------------------------------------------- | ------------------------------------------------------------ |
| dictionnaire `Record<id, ...>` (cultures, ruches) | une entrée par clé modifiée                                  |
| tableau d'objets qui ont tous un `id`             | une entrée par `id` modifié, ordre gardé (nouveaux à la fin) |
| tout le reste (nombre, texte, tableau sans `id`)  | la valeur entière quand elle change                          |

Préférer un dictionnaire par identifiant à un grand tableau sans `id`: il part entité par entité. Une seule entité doit rester petite (un coffre plein fait 1,2 Ko). Le test « système factice » de `tests/etat-lieu.test.ts` ajoute un dictionnaire, une liste et une valeur sans une ligne de réseau.

## Pires cas, calculés depuis le contenu

`tests/tailles-reelles.test.ts` (CE03, AA05, IP04) lit les fiches et les schémas, sans liste écrite à la main: un dialogue ou un champ de plus compte de lui-même. Des faits qui s'excluent y sont ensemble: ce sont des bornes hautes, sauf les rangements posés, qui suivent les règles du mode déco (51 armoires dans la maison restaurée et vidée: un cas atteignable, pas un maximum prouvé).

| État au pire                                    | Octets  | Voyage en   | À savoir                                 |
| ----------------------------------------------- | ------- | ----------- | ---------------------------------------- |
| progression, tout fait en trente jours, Aubrune | 280 749 | 29 morceaux | 4 084 faits écrits, 84 oubliés           |
| la même, avec Hautefonte                        | 298 540 | 31 morceaux | 4 766 faits écrits, 475 oubliés          |
| lieu, Aubrune                                   | 148 743 | 15 morceaux | dont 101 821 de meubles                  |
| lieu, Hautefonte montée                         | 68 776  | 8 morceaux  | service, tramway et archives compris     |
| sauvegarde, lieux livrés, au jour 999           | 304 452 |             | budget d'essai 524 288                   |
| la même, avec Hautefonte                        | 364 579 |             | même budget; mur du manifeste: 1 048 576 |

Meubles d'un lieu: 400 au plus portent un état (`PLACE_BRICK_OBJECTS_MAX`, contrôlé par `valider.ts`), d'après l'état de départ de leurs briques (`initialBrickStates`), pas d'après une liste. Un siège en porte un: qui y est assis. Hautefonte en a 179, plus 668 sans état. Portée à 400 avec des sièges: 79 716 octets en 9 morceaux, et la sauvegarde tient (`tests/tailles-reelles.test.ts`). Un meuble sans état ne coûte rien à la sauvegarde et environ 34 octets à la première révision du lieu: avec 8 000 de plus, 42 morceaux sur 64. Un rangement plein coûte, lui, environ 1 Ko: 221 armoires de plus feraient déborder la sauvegarde, et c'est l'essai en octets qui le dirait, pas le compte.

Mur des 64 morceaux (`MAX_PARTS`): la progression l'atteindrait vers 8 900 faits, près du double du pire d'aujourd'hui. Au-delà, l'invité refuse la révision et garde son dernier état; s'il relance son jeu, il n'est jamais prêt. Il lit une fois l'alerte générale d'un message refusé (`session.ts`), qui n'en dit pas la cause. L'hôte le journalise dès 58 morceaux, puis en erreur au-delà de 64, une fois par séance pour la progression et pour chaque lieu (`tests/reseau-murs.test.ts`). Rien ne le dit encore au joueur qui héberge.

Le nombre de clés possibles est fini: passé trente jours où tout se fait, la progression ne grossit plus que des chiffres du jour. Les 32 768 octets de `BUDGET_BYTES.progress` et `BUDGET_BYTES.place`, et les 65 536 de `PLACE_OBJECTS_STATE_BYTES`, ne gardent donc que les états fabriqués de `tailles.test.ts` et de `grands-lieux.test.ts`, pas une vraie fin de partie; aucun message n'a cette taille.

## Débit

Une minute chargée au pire (`tests/etat-lieu.test.ts`, 80 ms, 20 ms de gigue, 2 % de pertes): 11,5 Ko/s en tout sur le lieu d'essai, dont 6 sur le canal rapide et 5,3 sur l'état du lieu. Avec les 32 habitants d'un grand lieu en marche, le canal rapide seul monte à 30,6 Ko/s (habitants au centième: cm, centièmes de radian), 36 Ko/s en tout, soit 0,3 Mbit/s, moins de 2 % d'un Wi-Fi lent. Le levier suivant, s'il faut descendre sous 30 Ko/s, est le canal rapide (habitants loin des deux joueurs envoyés moins souvent, ce qui touche `FastSchema`), pas l'état lent.

Un message hors budget n'est jamais envoyé ni fatal: il est journalisé (avertissement au-delà de 75 % du budget).

Tests: `tests/reseau-gigue.test.ts` (banc de gigue, geste prédit), `tests/reseau-envois.test.ts` (tailles au pire, progression, bascule, reprise), `tests/etat-lieu.test.ts` (état du lieu par morceaux, système factice, débit), `tests/reseau-etat-partage.test.ts` (égalité de l'état entre hôte et invité, couverture des champs, reconnexion, coût). `tests/reconnexion-activites.test.ts` (coupure en pleine activité, une par activité, reprise d'une sauvegarde). Aides: `tests/aides-reseau.ts` (lien virtuel, prédicteur et pas factices), `tests/aides-coupure.ts` (banc des coupures: fil qui garde les messages fiables comme la liaison de Duo, 2 s sans l'autre, pause, retour).
