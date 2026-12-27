# Service de restaurant (« Midi pile »)

Contrat: `docs/jeux/jeu-1/refonte/hautefonte/02-gameplay-exclusif.md`, section 3. Deux postes reliés par un passe-plat: la **salle** voit les gens, la **cuisine** voit les papiers, on se parle.

| Fichier                 | Rôle                                                                                                     |
| ----------------------- | -------------------------------------------------------------------------------------------------------- |
| `index.ts`              | le système de l'hôte: tabliers, arrivées, travaux, pourboires, échange de postes, fermeture              |
| `lecture.ts`            | pur: heures, humeur, et `serviceView`: ce que CE poste a le droit de voir (rien d'autre ne va à l'écran) |
| `offres.ts`, `visee.ts` | purs: ce que la touche d'action offre à ce poste devant chaque meuble, et le meuble visé                 |
| `plats.ts`              | purs: poste, geste raccourci (celui de `cuisine/minijeu.ts`), ticket et vignette d'une recette `service` |
| `briques.ts`            | brique `apron`: le crochet où l'on prend son poste                                                       |
| `faits.ts`              | faits écrits: `services.<id>.faits`, `.jour`, `.servis`, `.record`, `.don-<don>` (lus par les quêtes)    |
| `reglages.ts`           | toutes les durées et les parts, communes aux services                                                    |
| `valider.ts`            | contrôles au chargement: meubles, plats, clients, créneau, assez de types pour les couverts              |

État: `etat/service.ts`, dans le lieu (`place.service`), entier sur les deux machines et dans la sauvegarde. La séparation des informations se fait à la lecture: l'interface et le rendu passent par `serviceView`, jamais par l'état. Rien à déclarer pour les coupures: la pause suspend, la reprise d'une sauvegarde rend le geste en cours (ticket à refaire) et garde tout le reste.

Écran: `src/interface/service/`. Clients et assiettes: `src/rendu/service/`. Tests: `tests/service.test.ts`, `tests/service-rythme.test.ts` (deux robots), `tests/visa-brasserie.test.ts`.

## Ajouter un type de client

1. `pnpm nouveau client-type <id> <lieu>` crée `lieux/<lieu>/clients/<id>.json`. Lieu pas encore livré (Hautefonte): copie le gabarit dans `donnees-src/lieux/<lieu>/clients/`, sans ses commentaires.
2. Remplis ses huit champs (nom avec article, patience, tic, plats aimés et détestés, arrivée, départ, apparence).
3. C'est tout: il vient à tous les niveaux dont `minPatience` ne dépasse pas sa patience.

## Ajouter un plat à l'ardoise

1. Dans la recette (`commun/recettes/<id>.json`), ajoute `"service": { "hint": "un dessert chaud", "garnish": "miel" }`.
2. C'est tout: il paraît dès que le duo connaît la recette. Plat de la maison: son identifiant dans `house` du service.

## Ajouter un service

1. `pnpm nouveau service <id> <lieu>` crée `lieux/<lieu>/services/<id>.json` (même remarque pour un lieu pas encore livré).
2. Pose les meubles par l'Atelier: tables et chaises, un passe-plat, deux crochets à brique `apron`, feux, plan de travail, plonge; écris leurs identifiants dans `room`.
3. Au moins autant de types de clients que de couverts; un niveau sans condition d'abord. `pnpm test`: le chargeur nomme toute faute.

## Commandes toutes différentes

Deux commandes ouvertes en même temps diffèrent par le plat ou par la variante (`SERVICE.client.distinctOrders`), tant que l'ardoise et les goûts du client le permettent: se dire quel numéro va à quelle table est tout le jeu. Le choix se fait quand la commande part en cuisine. Deux recettes marquées `service` n'ont jamais la même vignette (contrôle au chargement).

## Rythme mesuré (2026-12-27)

Service d'une étoile, deux robots raisonnables (0,7 s de réflexion entre deux gestes, marche et gestes vrais), 28 graines: 1,9 ticket par minute (8 en 4 min 10), 8 clients servis sur 8, pourboires de 4,10 € à 6,15 €. Plus long temps mort: 9,0 s en salle (les deux premiers clients lisent et attendent leur plat), aucun en cuisine. En tout, la salle a 24 à 58 s de creux par service: le temps de se parler. Ce qui tient la cuisine occupée entre deux tickets: les garnitures d'avance et la vaisselle du matin. Toucher à `SERVICE.arrivals`, `client.eat` ou `plates` demande de relancer `tests/service-rythme.test.ts`.
