# Tramway et rendez-vous (« Les correspondances »)

Contrat: `docs/jeux/jeu-1/refonte/hautefonte/02-gameplay-exclusif.md`, section 4. Données: `lieux/<lieu>/tramway/<id>.json`, un dossier plat, trois types de fiches (`kind`): `ligne-de-tram`, `arret`, `rendez-vous` (schéma `donnees/schemas/tramway.ts`, lues par `charger-temps.ts` dans `content.time.trams`).

| Fichier          | Rôle                                                                                                                          |
| ---------------- | ----------------------------------------------------------------------------------------------------------------------------- |
| `horaires.ts`    | pur: départs, passages, séjours d'une rame à quai (`visitsAt`: d'où elle vient, ce qu'elle repart faire, dépôt)               |
| `rames.ts`       | pur: pose de chaque rame visible à une heure donnée; rejoint les trains (`monde/trains.ts`: obstacles, dégagement, habitants) |
| `lecture.ts`     | pur: trajet en cours, panneau, coup d'œil, abri, moitié d'énoncé d'un joueur                                                  |
| `paroles.ts`     | pur: qui conduit cette course, et la phrase du moment                                                                         |
| `parcours.ts`    | pur: la ville d'un tronçon (longueur, mouvement, quel décor est où); lu par les paroles et par la scène du voyage             |
| `cible.ts`       | pur: portières et panneaux sous la touche d'action, tarif, refus                                                              |
| `index.ts`       | le système de l'hôte: monter, payer, installer, faire filer l'heure, noter les détails vus, descendre, bruits de rame         |
| `rendez-vous.ts` | le système des rendez-vous: donné, vérifié à l'heure dite, tenu ou reporté au lendemain                                       |
| `places.ts`      | qui est à bord (déplacement, visée, prédiction de l'invité)                                                                   |
| `valider.ts`     | contrôles au chargement                                                                                                       |

- **Une seule horloge.** Panneau, Indicateur, coup d'œil, abri et rames lisent `horaires.ts`. Une rame est une fonction de l'heure: rien d'elle n'est transmis ni sauvegardé.
- **État** (`etat/tramway.ts`, `place.tramway`): les deux trajets et les rendez-vous donnés. Rien à déclarer pour les coupures: la pause suspend, la reprise relit l'heure.
- **À bord**, la touche d'action fait descendre à un arrêt ouvert, dit pourquoi un arrêt est fermé, et entre deux arrêts demande que l'heure file. Elle ne file que si l'autre joueur est aussi à bord et le demande, ou attend un passage (brique `wait`).
- **Filer se redemande** à chaque arrêt, ouvert ou non; un détail passé pendant que l'heure file n'est pas noté.
- **Horloge figée** (scène d'histoire): `place.tramway.pauses` garde l'heure de la scène et les minutes écoulées depuis. Chaque rame finit son mouvement puis attend à quai (`rameTime`); aucune ne part ni n'entre; l'heure la rattrape ensuite. L'horaire n'en sait rien. `ownClock` sur les poses: une rame n'empêche jamais de figer l'horloge.
- **Redescendre avant le départ** rend le ticket ou les pièces. Au terminus, tout le monde descend.
- **Moitiés d'énoncé**: l'état entier est sur les deux machines; l'interface ne lit que `meetingsOf(look, joueur)`.

## Ajouter une ligne, un arrêt, un rendez-vous (aucun code)

1. `pnpm nouveau ligne-de-tram|arret|rendez-vous <id> <lieu>` (Hautefonte fermée: copier le gabarit dans `donnees-src/lieux/hautefonte/tramway/`, sans ses commentaires).
2. Ligne: sa lettre (de A à Z: la girouette s'écrit d'elle-même quand le modèle ne la porte pas), ses arrêts dans l'ordre, ses minutes, ses départs, son équipage; elle paraît aux panneaux de chaque arrêt nommé.
   Chaque tronçon (`leg`) a ses décors (`scenery`, deux de préférence: chacun doit remplir l'écran au moins une fois), son détail à voir par la vitre (`sight`: un voyageur le montre au milieu de son décor, puis il se note à l'Indicateur de chacun; `gift` de la ligne récompense qui les a tous vus; `{cadeau}` y dit ce qui a vraiment été donné, tickets ou pièces) et `crosses: true` là où l'on croise une rame sur l'ouvrage. Le quartier d'un arrêt (`scenery` de sa fiche) se voit en plus à l'arrivée et au départ, son nom sur les plaques.
3. **Ouvrir un arrêt**: quand le plan pose la voie (`rails`, `embedded`), le quai et ses meubles, remplir `platform` (point, panneaux, abri, un quai par ligne) et mettre `closed` à `null`. Rien d'autre dans les fiches. Côté plan, ajouter la liaison à la table `liaisons` de `plan/dehors/chemins.json` (gabarit: `donnees-src/_gabarits/plan/liaison.jsonc`), entre les points des deux quais: `tests/tramway.test.ts` refuse toute différence. Une ligne qui passe par un arrêt ouvert s'y arrête au moins 3 minutes de jeu (`dwell`), le temps que les portes s'ouvrent, et doit y avoir son quai dans `quays`: sinon le chargement la refuse.
4. `quays`: deux lignes peuvent prendre la même voie si leurs rames n'y sont jamais ensemble (contrôlé); `align` met le centre d'une caisse au droit d'un point; `doors` est le flanc qui touche le quai, vu dans le sens de la marche d'arrivée; `approach` et `exit` cachent la rame derrière un ouvrage ou le bord de la carte.
   `depot`: une halle par voie, avec les rames qui y dorment (`rames`: rangs dans le `cycle` de `numbered`). À Hautefonte: halle 1, la rame de rang 1, seule parce qu'elle ressort pour le départ de 23 h; halle 2, Gisèle (la 7), que Jo ramène, puis le rang 3 (on les remet dans l'ordre du matin la nuit, portes fermées); halle 3, la plus loin de l'arrêt, le rang 0: premier parti à 6 h, il ne croise personne en sortant. Entre deux courses de la journée (le rang 0 de 21 h 7 à 21 h 58), une rame attend en halle 1, la plus proche. Les suivants sortent des halles proches: d'une halle plus lointaine, ils couperaient la route à la rame qui vient de partir. La Rapide n'y dort pas (elle passe la nuit aux Arcades).
5. `works`: le fil (points et hauteurs), ses consoles, les portails; rendu seul.
6. Rendez-vous: deux endroits, une heure, deux moitiés; un dialogue écrit le fait de `when`, un autre lit `rendez-vous.<id>` à « fait ».
7. `pnpm exec vitest run tests/tramway.test.ts`: collisions sur toute la journée, heures affichées contre passages réels, exemplaires factices.
8. Équipage: `crew` est lu dans l'ordre; `numbered: true` ne conduit que la rame numérotée (une habitante ne conduit jamais deux rames à la fois, contrôlé); sans fiche d'habitant, `names` donne un nom par rame (contrôlé aussi). Une phrase liée à un décor (`{ "text": ..., "scenery": "pont" }`) ou à des heures (`from`, `to`) ne se dit que là: elle commence quand son décor entre à l'image et se tait quand il en sort. `"rain": true`: seulement s'il pleut. La première de chaque arrêt annonce le départ; le validateur refuse celle qui ne se dirait jamais, et un équipage qui n'aurait à l'arrivée que sa phrase de départ.
9. Regarder: `pnpm atelier voir <lieu> --cible x,y --heure 10:06`.

## Liaisons entre quartiers

Source unique: l'ordre des arrêts des lignes (`services[].calls`). `liaisons.ts` en tire les paires d'arrêts ouverts qui se suivent (un arrêt fermé se traverse). La table `liaisons` du plan est une copie pour les outils, qui ne lisent pas les fiches.

- `noyau/deblocage.ts`: un quai relié compte comme une porte; qui est descendu là n'y est pas coincé, même si la ligne a fermé.
- `lieux/zones.ts`: un quartier desservi s'ouvre avec la ligne (`open`), verrous à part.
- `habitants/chemins.ts`: le tram ne sert que si rien n'y mène à pied; l'habitant marche au quai, puis passe d'un coup à l'autre, sans attendre de rame ni payer.

## Rendu

`rendu/tramway/` est un lot chargé à l'entrée d'un lieu qui a un réseau. Il n'importe ni Three.js ni l'encre: le moteur les lui prête (`emprunts.ts`, `outils.ts`), sans quoi la fabrication les sortirait du lot principal pour les partager.
