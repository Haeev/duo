# Retour des gestes

Un fichier par clip de geste (`<clip>.json`, gabarit `donnees/_gabarits/retour-de-geste.jsonc`, schéma `src/donnees/schemas/retour-geste.ts`): quand le geste porte, l'objet touché réagit (0,2 à 0,4 s) et quelques particules partent. Purement visuel, joué par `src/rendu/gestes/couche.ts` sur les événements de l'hôte (`gesture_done`, ou `gesture_started` avec `"moment": "start"`), pareil chez les deux joueurs. Le son du geste est ailleurs (`src/audio/donnees/evenements.json`).

## Ajouter ou régler un retour

1. `pnpm nouveau retour-de-geste <clip>`: le clip est celui d'une ressource (`commun/ressources/`) ou d'une brique de meuble (`commun/meubles/`).
2. `pourquoi`: ce que fait l'objet et d'où partent les particules, en une ou deux phrases.
3. `reaction`: `tilt` (degrés, à l'opposé du joueur), `cycles` (0,5: une poussée; 2 à 3: un tremblement), `dip` (m, tassement), `seconds` (0,2 à 0,4). `null` si l'objet ne bouge pas.
4. `particles`: forme (`leaf`, `chip`, `clod`, `drop`), 12 au plus (le lot entier en tient 48, toutes gerbes confondues), couleurs de la palette, départ `target` (au pied de l'objet) ou `player` (à `ahead` m devant le joueur), hauteur, vitesse, montée, chute, flottement, vie.
5. Retouche par objet (`"seasons": ["autumn"]` la limite à ces saisons, absent = toutes; hors saison, la fiche du clip s'applique): dans la fiche de la ressource ou du meuble, `"feedback": { "reaction": null }` ou `"feedback": { "particles": { "colors": ["#c9822f"] } }`. Chaque champ donné remplace celui du clip; la ressource l'emporte sur le meuble. Exemples: `terre-cultivable` (les cases sont dessinées à part, la terre ne bouge pas), `douche` (gouttes depuis la pomme), `pommier-d-automne` (feuilles rousses, limitées à l'automne).
6. Regarder: deux captures, avant le coup et pendant (`pnpm exec vite --port 5181`, puis `node src/rendu/gestes/demo/capture.ts <dossier>`).
7. Contrôle: `pnpm exec vitest run tests/rendu/retour-des-gestes.test.ts tests/criteres/ca-16-retour-des-gestes.test.ts` (chaque clip de la liste des gestes a sa fiche; un geste factice tiré du gabarit réagit et jette ses particules).
8. Aucun code à toucher: un clip sans fiche n'a simplement pas de retour, et le test le signale.
