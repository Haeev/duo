# Courses de véhicule de voie (la course du portail)

Règle et valeurs: `docs/jeux/jeu-1/refonte/draisine-et-rayon.md`. Données: `lieux/<lieu>/courses/<id>.json` (schéma `src/donnees/schemas/course.ts`, gabarit `donnees/_gabarits/course.jsonc`). Le moteur ne nomme aucune course.

| Fichier                          | Rôle                                                                                                                                     |
| -------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------- |
| `index.ts`                       | le système de l'hôte: `race_toggle` (préparer, annuler), départ quand le véhicule s'ébranle, points de passage, arrivée, record, abandon |
| `lecture.ts`                     | pur: course proposée ici (`raceOffered`), vue du chrono (`raceView`), record, temps lisible; l'hôte et les deux interfaces le lisent     |
| `validation.ts`                  | contrôles appelés par `donnees/valider.ts`: véhicule, arrêts, parcours, temps sous la limite                                             |
| `intentions.ts`, `evenements.ts` | `race_toggle`; `race_ready`, `race_started`, `race_checkpoint`, `race_finished`, `race_abandoned`                                        |
| `reglages.ts`                    | clés de la mémoire de la partie                                                                                                          |

État: champ facultatif `race` de l'état du véhicule (`etat/vehicules.ts`, tranche du lieu): l'invité le reçoit avec la draisine, la pause arrête le chrono (il compte des pas), la reprise d'une sauvegarde l'oublie (`restVehicles`). Mémoire: `courses.<id>.record` (centièmes), `courses.<id>.parties`, `courses.<id>.battu`. Interface: l'indicateur de la draisine (`interface/vehicule.ts`), touche Entrée (action `confirm`) ou son bouton. Test: `tests/course-draisine.test.ts`.

## Ajouter une course (aucun code)

1. `pnpm nouveau course <id> <lieu>`, puis ouvre `donnees/_gabarits/course.jsonc` à côté.
2. `vehicle`: un véhicule du lieu; `start` et `via`: des arrêts de sa fiche (le dernier est l'arrivée).
3. `target` (temps à battre et son nom), `limit`: mesure le temps au battement parfait d'abord (le test de la course l'écrit).
4. `when`: les conditions d'histoire (la clé du véhicule, les verrous ouverts sur le parcours).
5. `beaten`: les effets de la première victoire sur le temps à battre (un fait, en général).
6. `lines`: la règle en une phrase, le bouton, l'attente du départ, l'exploit (`{temps}`), en tutoyant.
7. `pourquoi`: d'où vient la course et son temps.
8. `pnpm exec vitest run tests/course-draisine.test.ts` (une course factice y est tirée du gabarit).
