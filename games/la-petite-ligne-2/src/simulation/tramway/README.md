# Tramway et rendez-vous (« Les correspondances »)

Contrat: `docs/jeux/jeu-1/refonte/hautefonte/02-gameplay-exclusif.md`, section 4. Données: `lieux/<lieu>/tramway/<id>.json`, un dossier plat, trois types de fiches (`kind`): `ligne-de-tram`, `arret`, `rendez-vous` (schéma `donnees/schemas/tramway.ts`, lues par `charger-temps.ts` dans `content.time.trams`).

| Fichier          | Rôle                                                                                                                          |
| ---------------- | ----------------------------------------------------------------------------------------------------------------------------- |
| `horaires.ts`    | pur: départs, passages, séjours d'une rame à quai (`visitsAt`: d'où elle vient, ce qu'elle repart faire, dépôt)               |
| `rames.ts`       | pur: pose de chaque rame visible à une heure donnée; rejoint les trains (`monde/trains.ts`: obstacles, dégagement, habitants) |
| `lecture.ts`     | pur: trajet en cours, phrase dite à bord, panneau, coup d'œil, abri, moitié d'énoncé d'un joueur                              |
| `cible.ts`       | pur: portières et panneaux sous la touche d'action, tarif, refus                                                              |
| `index.ts`       | le système de l'hôte: monter, payer, installer, faire filer l'heure, descendre, bruits de rame                                |
| `rendez-vous.ts` | le système des rendez-vous: donné, vérifié à l'heure dite, tenu ou reporté au lendemain                                       |
| `places.ts`      | qui est à bord (déplacement, visée, prédiction de l'invité)                                                                   |
| `valider.ts`     | contrôles au chargement                                                                                                       |

- **Une seule horloge.** Panneau, Indicateur, coup d'œil, abri et rames lisent `horaires.ts`. Une rame est une fonction de l'heure: rien d'elle n'est transmis ni sauvegardé.
- **État** (`etat/tramway.ts`, `place.tramway`): les deux trajets et les rendez-vous donnés. Rien à déclarer pour les coupures: la pause suspend, la reprise relit l'heure.
- **À bord**, la touche d'action fait descendre à un arrêt ouvert, dit pourquoi un arrêt est fermé, et entre deux arrêts demande que l'heure file. Elle ne file que si l'autre joueur est aussi à bord et le demande, ou attend un passage (brique `wait`).
- **Redescendre avant le départ** rend le ticket ou les pièces. Au terminus, tout le monde descend.
- **Moitiés d'énoncé**: l'état entier est sur les deux machines; l'interface ne lit que `meetingsOf(look, joueur)`.

## Ajouter une ligne, un arrêt, un rendez-vous (aucun code)

1. `pnpm nouveau ligne-de-tram|arret|rendez-vous <id> <lieu>` (Hautefonte fermée: copier le gabarit dans `donnees-src/lieux/hautefonte/tramway/`, sans ses commentaires).
2. Ligne: ses arrêts dans l'ordre, ses minutes, ses départs, son équipage; elle paraît aux panneaux de chaque arrêt nommé.
3. **Ouvrir un arrêt**: quand le plan pose la voie (`rails`, `embedded`), le quai et ses meubles, remplir `platform` (point, panneaux, abri, un quai par ligne) et mettre `closed` à `null`. Rien d'autre dans les fiches. Côté plan, ajouter la liaison à la table `liaisons` de `plan/dehors/chemins.json` (gabarit: `donnees-src/_gabarits/plan/liaison.jsonc`), entre les points des deux quais: `tests/tramway.test.ts` refuse toute différence. Une ligne qui passe par un arrêt ouvert s'y arrête au moins 3 minutes de jeu (`dwell`), le temps que les portes s'ouvrent.
4. `quays`: `align` met le centre d'une caisse au droit d'un point; `doors` est le flanc qui touche le quai, vu dans le sens de la marche d'arrivée; `approach` et `exit` cachent la rame derrière un ouvrage ou le bord de la carte.
5. `works`: le fil (points et hauteurs), ses consoles, les portails; rendu seul.
6. Rendez-vous: deux endroits, une heure, deux moitiés; un dialogue écrit le fait de `when`, un autre lit `rendez-vous.<id>` à « fait ».
7. `pnpm exec vitest run tests/tramway.test.ts`: collisions sur toute la journée, heures affichées contre passages réels, exemplaires factices.
8. Regarder: `pnpm atelier voir <lieu> --cible x,y --heure 10:06`.

## Liaisons entre quartiers

Source unique: l'ordre des arrêts des lignes (`services[].calls`). `liaisons.ts` en tire les paires d'arrêts ouverts qui se suivent (un arrêt fermé se traverse). La table `liaisons` du plan est une copie pour les outils, qui ne lisent pas les fiches.

- `noyau/deblocage.ts`: un quai relié compte comme une porte; qui est descendu là n'y est pas coincé, même si la ligne a fermé.
- `lieux/zones.ts`: un quartier desservi s'ouvre avec la ligne (`open`), verrous à part.
- `habitants/chemins.ts`: le tram ne sert que si rien n'y mène à pied; l'habitant marche au quai, puis passe d'un coup à l'autre, sans attendre de rame ni payer.

## Rendu

`rendu/tramway/` est un lot chargé à l'entrée d'un lieu qui a un réseau. Il n'importe ni Three.js ni l'encre: le moteur les lui prête (`emprunts.ts`, `outils.ts`), sans quoi la fabrication les sortirait du lot principal pour les partager.
