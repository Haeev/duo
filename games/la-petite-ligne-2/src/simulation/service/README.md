# Service de restaurant (« Midi pile »)

Contrat: `docs/jeux/jeu-1/refonte/hautefonte/02-gameplay-exclusif.md`, section 3. Deux postes reliés par un passe-plat: la **salle** voit les gens, la **cuisine** voit les papiers, on se parle.

| Fichier                 | Rôle                                                                                                                                                                                                               |
| ----------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `porte.ts`              | la porte (ADR 0031): le moteur se charge avec le lieu qui déclare `"systems": ["service"]`                                                                                                                         |
| `moteur.ts`             | le système de l'hôte: tabliers, arrivées, travaux, pourboires, échange de postes, fermeture                                                                                                                        |
| `lecture.ts`            | pur: heures, humeur, et `serviceView`: ce que CE poste a le droit de voir (rien d'autre ne va à l'écran)                                                                                                           |
| `primes.ts`             | pur: les primes et leur partage, pour la fermeture et pour un service perdu à la reprise (`sauvegarde/service-perdu.ts`)                                                                                           |
| `offres.ts`, `visee.ts` | purs: ce que la touche d'action offre à ce poste devant chaque meuble, et le meuble visé                                                                                                                           |
| `plats.ts`              | purs: poste, geste raccourci (celui de `cuisine/minijeu.ts`), ticket et vignette d'une recette `service`                                                                                                           |
| `briques.ts`            | brique `apron`: le crochet où l'on prend son poste                                                                                                                                                                 |
| `faits.ts`              | faits écrits: `services.<id>.faits`, `.jour`, `.servis`, `.record-<étoiles>`, `.reussis`, `.jouee`, `.reussie`, `.rates`, `.baisse` (proposition abaissée), `.suite` (réussites de suite), `.cloche`, `.don-<don>` |
| `arrivees.ts`           | combien de clients viendront, et si le service compterait                                                                                                                                                          |
| `reglages.ts`           | toutes les durées et les parts, communes aux services                                                                                                                                                              |
| `valider.ts`            | contrôles à l'entrée du lieu, avec le moteur: meubles, plats, clients, créneau, types pour les couverts                                                                                                            |

**Contrôle tardif**: `valider.ts` arrive avec le moteur, donc à l'entrée dans la ville. Sur la machine des joueurs, la partie `service` des plats communs (`commun/recettes`) et les crochets de tablier ne sont plus contrôlés avant; les essais, moteurs donnés d'avance, contrôlent toujours tout. Une fiche fausse ou un moteur absent tient le lieu fermé, avec son message (`tests/service-fiche-fausse.test.ts`).

État: `etat/service.ts`, dans le lieu (`place.service`), entier sur les deux machines et dans la sauvegarde. La séparation des informations se fait à la lecture: l'interface et le rendu passent par `serviceView`, jamais par l'état. Rien à déclarer pour les coupures: la pause suspend, la reprise d'une sauvegarde rend le geste en cours (ticket à refaire) et garde tout le reste.

Écran: `src/interface/service/`. Clients et assiettes: `src/rendu/service/`. Tests: `tests/service.test.ts`, `tests/service-rythme.test.ts` (deux robots), `tests/visa-brasserie.test.ts`.

## Règles à savoir

- **Choisir** (`service_pick`, flèches gauche et droite): en cuisine le ticket à cuire, en salle l'assiette à prendre, au crochet l'étoile à jouer. Sans choix, le plus ancien. `ticketsToStart`, `platesToTake` et `chosenOf` (`lecture.ts`) disent quoi et lequel; `state.pick` retient le choix de chacun.
- **Numéros**: un paquet mélangé par la graine de la partie (`SERVICE.tickets`), sans ceux des tables. Rien à l'écran de la salle ne donne le numéro d'une table.
- **Assiette orpheline** (`isWanted`): son client est parti et personne d'autre n'attend ce plat. Barrée chez les deux, elle passe après les autres, ne compte pas dans la place du passe-plat, et se retire au passe-plat, sur le feu ou à la plonge.
- **Étoile gagnée, étoile jouée**: les étoiles ouvertes (`levelOf`) ne se perdent jamais. Seul un service réussi à la plus haute étoile ouverte compte pour la suivante (`reussis`): rejouer plus bas entraîne, et ne débloque rien. `proposedStars` propose la dernière réussie plus une, ou une de moins après `SERVICE.easeAfter` ratés de suite; elle reste alors abaissée (`baisse`) jusqu'à `SERVICE.riseAfter` réussites de suite à ce niveau (`suite`), ou une réussite plus haut, choisie aux flèches.
- **Trop tard pour réussir** (`arrivees.ts`, `trainingAt`): quand il viendrait moins de clients que le seuil, le bandeau des tabliers le dit avant. Ce service est un entraînement: ni réussi ni raté, il ne change pas la proposition, et la carte de fin ne reproche rien.
- **Prime et record par étoile**: `prime` du niveau (centimes) s'ajoute aux pourboires d'un service réussi; `record-<étoiles>` garde le meilleur de chaque niveau.
- **Ce que dit l'ouverture**: le mot du créneau (`hello` à midi, `lines.start` d'un autre créneau), puis l'annonce du niveau (`start`).
- **Image au noir** (`voyage/noir.ts`): une partie reprise suspend le service tant qu'un joueur est au noir (12 s au plus). Ses échéances partent d'autant plus tard, l'heure de fermeture aussi (`held`); un appui attend (`service-held`). Un travail commencé garde son geste et finit après; une note de cuisine rendue pendant ce temps compte, et le plat cuit quand le service reprend.
- **Aide partagée**: prise en plein service, elle vaut pour les attentes à venir. Après deux ratés de suite, la carte de fin rappelle qu'elle existe.
- **Heures**: on prend son tablier de 12 h à 13 h (`lastStart`), le soir de 19 h à 20 h. Pris tard, il reste moins de clients, et la part se compte sur les clients du niveau: voir « Trop tard pour réussir ».
- **Besoins**: un joueur à bout (faim, sommeil) ne peut pas prendre un tablier, mais un service commencé va au bout. La visée du service passe avant le contrôle des besoins, exprès: personne ne reste bloqué en plein coup de feu.
- **Serviettes** (`SERVICE.napkin`): tant qu'il en reste une, une table se dresse en `set` s; la suivante à commander en consomme une et patiente `patience` s de plus.
- **Dernière demi-minute** (`SERVICE.closing`): le patron l'annonce, et chaque table dressée ou assiette lavée rapporte quelques centimes.
- **Échange** (`SERVICE.swap`, `half` du niveau): proposé en grand `call` s, puis un signe au crochet; ceux qui attendent regagnent `fresh` s; prime `hands` si chacun a servi et envoyé une assiette.
- **Personne n'est servi à moitié**: un client dont on prend la commande, ou à qui on pose du pain, ne se lève pas avant la fin du geste.
- **Un client perdu** rend 5 s de patience à tous ceux qui attendent (`client.solace`): un coup de feu mal parti ne vide pas la salle.
- **Face au meuble** (`approche.ts`): pendant un geste, l'hôte tourne le joueur vers le meuble et l'avance d'un petit pas jusqu'à la place libre la plus proche (`SERVICE.stand`). La visée, elle, accepte toujours un meuble pris de biais.
- **Gestes et sons**: `servir`, `dresser` et `laver-assiette` sont des clips à lui (`assets-src/personnages/gestes.py`), et la cuisson prend `cook-stir`, cuillère en main (`commun/gestes/au-piano.json`). Le système n'émet pas `gesture_done`: il hériterait des sons et des feuilles de la cueillette.

## Ajouter un type de client

1. `pnpm nouveau client-type <id> <lieu>` crée `lieux/<lieu>/clients/<id>.json`. Lieu pas encore livré (Hautefonte): copie le gabarit dans `donnees-src/lieux/<lieu>/clients/`, sans ses commentaires.
2. Remplis ses huit champs (nom avec article, patience, tic, plats aimés et détestés, arrivée, départ, apparence).
3. C'est tout: il vient à tous les niveaux dont `minPatience` ne dépasse pas sa patience.
4. Facultatif: `served`, `lost` (répliques), `stars` (de quelle étoile à quelle étoile), `quirks` (ses manies), `companion` (qui s'assoit en face), `review` (ce qu'il écrit). Le gabarit les montre tous.

## Ajouter un plat à l'ardoise

1. Dans la recette (`commun/recettes/<id>.json`), ajoute `"service": { "hint": "un dessert chaud", "garnish": "miel" }`.
2. C'est tout: il paraît dès que le duo connaît la recette. Plat de la maison: son identifiant dans `house` du service.

## Ajouter un service

1. `pnpm nouveau service <id> <lieu>` crée `lieux/<lieu>/services/<id>.json` (même remarque pour un lieu pas encore livré). `where`, facultatif: où il se tient, préposition comprise (« à la brasserie »); lu si une sauvegarde ne peut plus reprendre le service.
2. Pose les meubles par l'Atelier: tables et chaises, un passe-plat, deux crochets à brique `apron`, feux, plan de travail, plonge; écris leurs identifiants dans `room`, avec le côté de la cuisine (`kitchen`) et le début de la file (`queue`).
3. Au moins autant de types de clients que de couverts; un niveau sans condition d'abord. `pnpm test`: le chargeur nomme toute faute.

## Commandes toutes différentes

Deux commandes ouvertes en même temps diffèrent par le plat ou par la variante (`SERVICE.client.distinctOrders`), tant que l'ardoise et les goûts du client le permettent: se dire quel numéro va à quelle table est tout le jeu. Le choix se fait quand la commande part en cuisine. Deux recettes marquées `service` n'ont jamais la même vignette (contrôle au chargement).

## Étoiles, créneaux et surprises

Un niveau (`levels`) est une ligne de champs: conditions, clients, tables ouvertes, rythme, coups de main. Un créneau (`sessions`: le soir, la fête du 14) rejoue les mêmes niveaux à d'autres heures, avec ses répliques, ses invités et ses propres faits (`faits-soir`, `jour-soir`).

- **Ce qui ouvre une étoile**: le nombre de services réussis (au moins 75 % des clients attendus servis) à la plus haute étoile ouverte (`reussis`), tous créneaux ensemble; rejouer plus bas n'en ajoute pas. Un service raté ne compte pas et ne coûte rien. **Provisoire** (2, 4, 7 et 11 services réussis): le cahier ouvre les étoiles par l'histoire; quand l'acte 2 et la première suite secondaire seront en données, leurs faits s'ajoutent au `when` du niveau (`any`).
- **Plat imposé** (`imposed`, `impose`): un quatrième plat, connu du duo ou non. On le commande et on le paie comme un plat aimé.
- **Coups de main** (`help`): les « deux serveurs de trop » refont une table, lavent une assiette, notent la commande de qui appelle depuis longtemps (à quatre et cinq étoiles, `spare`: seulement qui a perdu la moitié de sa patience, une toutes les 12 s au plus); Léonce coupe une garniture. Chacun à son allure, donc les joueurs gagnent à les devancer.
- **Cuisine chargée**: `batch`, deux tickets du même plat partent d'un geste; `rush`, la salle relance un ticket: il est marqué, la cuisine décide.
- **Manies** (`quirks`): `whim` corrige un ticket en cours, `copies` commande comme un voisin à la garniture près, `strict` paie tout ou rien, `loud` est marqué pressé d'office, `read` et `eat` changent ses durées.
- **L'assiette oubliée**: ce qui reste au passe-plat à la fermeture ressort deux services plus tard sous une cloche. La salle la sert à qui n'a pas encore commandé. Lâchée, elle retourne au passe-plat.
- **Tablier**: `rendu/service/tablier.ts` le pose sur la tenue des deux joueurs, d'après leur poste, sans rien écrire dans leur apparence.
- **Entre deux tables**, la salle plie des serviettes (5 s de patience pour le prochain client); entre deux tickets, la cuisine lave et coupe.

## Rythme mesuré (2026-12-28)

Duo attentif, 28 graines par étoile, réflexion de 0,7 s entre deux gestes, marche et gestes vrais. `ATTENTIVE` (`tests/aides-service.ts`) coupe les coins, court dès deux mètres et coupe des garnitures avant d'en manquer; `REASONABLE`, le duo du tutoriel, suit les cases et oublie des garnitures. Aucun des deux n'a l'aide de patience.

| Étoiles | Clients | Tables | Tickets par minute | Servis (moyenne, pire) | Pourboires (moins, moyenne, plus) | Plus long temps mort (salle, cuisine) |
| ------- | ------- | ------ | ------------------ | ---------------------- | --------------------------------- | ------------------------------------- |
| 1       | 8       | 3      | 1,9                | 100 %, 100 %           | 6,00 €, 6,50 €, 7,00 €            | 8 s, 0 s                              |
| 2       | 12      | 4      | 2,9                | 100 %, 100 %           | 7,15 €, 8,19 €, 9,25 €            | 0 s, 0 s                              |
| 3       | 16      | 5      | 3,8                | 98 %, 94 %             | 9,40 €, 10,74 €, 12,10 €          | 0 s, 5 s                              |
| 4       | 20      | 5      | 4,8                | 88 %, 80 %             | 10,25 €, 11,85 €, 13,75 €         | 0 s, 4 s                              |
| 5       | 21      | 5      | 4,9                | 77 %, 67 %             | 7,05 €, 13,71 €, 17,25 €          | 0 s, 5 s                              |

- À une étoile, le duo du tutoriel (5 graines) sert aussi tout le monde, pour 3,90 € à 4,55 €.
- Pourboires mesurés le 2026-12-30, 28 graines par étoile, primes comprises (1 € à quatre, 5,50 € à cinq, si le service est réussi). Sans prime, cinq étoiles rapportait moins que quatre: 9,39 € contre 10,85 €. Le duo lent (1,2 s) gagne 9,48 € à quatre et 9,27 € à cinq, où il ne réussit que 7 services sur 28.
- Mesuré le 2026-12-29: 28 graines à quatre et cinq étoiles, 14 à trois. À quatre et cinq étoiles, le duo note 97 % des commandes lui-même: les serveurs de trop ne sont qu'un filet. L'aide de patience, que les robots n'ont pas, est faite pour les duos plus lents.
- Duos plus lents, 28 graines, part servie (moyenne, pire) et services réussis (75 % des clients). Le premier service se réussit toujours; les étoiles ne montent qu'avec des services réussis, un duo reste donc au niveau qu'il tient. Gardé en entier par `tests/longues/service-tenue.longue.ts`; `tests/service-tenue.test.ts` n'en joue que les 80 premières secondes.

Deux étoiles est remesuré le 2026-12-30 à 12 clients au lieu de 14. À 14, un duo ordinaire (2 s entre deux gestes, sans aide) y réussissait 9 services sur 28, contre 21 à trois étoiles: la marche était à l'envers. À 12, il en réussit 26, et 28 à une étoile; le duo rapide n'attend toujours jamais. `tests/service-ordre-etoiles.test.ts` garde cet ordre. À trois étoiles, débutants et hésitants datent du 2026-12-29.

**L'écart entre deux arrivées à deux étoiles** passe de 16 à 18 s le 2026-12-30: avec 12 clients au lieu de 14, le dernier arrivait trop tôt. À 18 s, la fin calme tient dans la dernière demi-minute, celle où l'on range. Mesuré hors dépôt, 28 graines, sans aide, dans l'ordre duo attentif (0,7 s), lent (1,2 s), ordinaire (2 s):

| Écart | Dernier client | Fin où plus personne n'attend | Services réussis sur 28 | Pourboires moyens      |
| ----- | -------------- | ----------------------------- | ----------------------- | ---------------------- |
| 16 s  | 167 s          | 39 s, 28 s, 8 s               | 28, 28, 25              | 8,12 €, 7,25 €, 5,44 € |
| 18 s  | 187 s          | 25 s, 19 s, 3 s               | 28, 28, 26              | 8,19 €, 7,56 €, 5,72 € |
| 20 s  | 207 s          | 8 s, 5 s, 0 s                 | 28, 28, 27              | 8,44 €, 7,65 €, 5,55 € |

À 20 s, le duo attentif attend 3 s sans rien à faire.

| Étoiles | Soigneux et lent (1,2 s) | Débutants (1,2 s, oublient des garnitures) | Hésitants (2 s, idem) |
| ------- | ------------------------ | ------------------------------------------ | --------------------- |
| 1       | 100 %, 88 %, 28 sur 28   | 91 %, 88 %, 10 sur 10                      | 84 %, 75 %, 14 sur 14 |
| 2       | 99 %, 92 %, 28 sur 28    | 98 %, 92 %, 28 sur 28                      | 80 %, 67 %, 26 sur 28 |
| 3       | 96 %, 88 %, 28 sur 28    | 72 %, 63 %, 13 sur 28                      | non mesuré            |
| 4       | 77 %, 70 %, 25 sur 28    | non mesuré                                 | non mesuré            |
| 5       | 69 %, 52 %, 7 sur 28     | non mesuré                                 | non mesuré            |

- **La marche mesurée**: les hésitants butaient à deux étoiles avec 14 clients (1 service réussi sur 28, 26 avec 12), les débutants réussissaient 0 service sur 28 à trois. Décision du 2026-12-29: trois étoiles passe de 20 à 16 clients (écart 13,5 s au lieu de 10,8), et ils en réussissent 13 sur 28. Si une vraie partie bloque encore, premier levier: la patience des clients à trois étoiles, avant les arrivées ou le nombre de clients; relancer ensuite le test long.
- Temps mort: rien d'utile à faire, où que soit le joueur. Il est nul dès deux étoiles parce qu'il reste toujours une serviette à plier ou une assiette à laver.
- **Ce qui rend cinq étoiles plus dur que quatre**: un duo rodé réussit 22 services sur 28 au lieu de 28, un duo lent 7 au lieu de 25. Cinq clients poussent la porte en douze secondes au lieu de trois, ils sont 21 au lieu de 20, et les plats restent 6,5 s sur le feu au lieu de 4. C'est la cuisson qui règle la difficulté: elle pèse autant sur tous les duos. Ajouter des clients écarte les duos lents bien avant de gêner les autres (à 24, aucun n'y arrive).
- Toucher à `SERVICE.arrivals`, `client.eat`, `tip` ou au rythme d'un niveau demande de relancer les essais longs `service-rythme` et `service-tenue` (`tests/longues`): la suite rapide ne joue que l'ouverture.

### Dernier passage vert des essais longs

À remplir à chaque passage: date, commit joué, résultats. Un rouge se corrige dans le jeu ou dans la fiche, jamais en desserrant une borne.

| Date       | Commit    | `service-rythme` | `service-tenue` | Durée  |
| ---------- | --------- | ---------------- | --------------- | ------ |
| 2026-12-30 | 5cc84ef21 | 18 sur 18        | 13 sur 13       | 38 min |
| 2026-12-30 | ff9768dfb | 18 sur 18        | 13 sur 13       | 56 min |

Commande: `npx vitest run --config vitest.longues.config.ts tests/longues/service-rythme.longue.ts tests/longues/service-tenue.longue.ts`.
