# Sauvegardes de la version 0.22.0

États du monde (`WorldState`, `DATA_SCHEMA` 2) écrits par le code de la 0.22.0 (commit `fc9fdc86`), relus par `tests/sauvegarde-0-22.test.ts`. Rien de personnel: deux joueurs fictifs (`membre-a` Ada, `membre-b` Bob).

| Fichier                                                   | Contenu                                                                                                                                                                |
| --------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `debut.json`                                              | Trois secondes dans le train de nuit, partie neuve.                                                                                                                    |
| `milieu.json`                                             | Aubrune, jour 6: argent, sac, trois pièces de la maison refaites, un tabouret et un lit posés, un radis semé au potager.                                               |
| `maison-complete.json`                                    | Jour 9: quatre pièces refaites, trois meubles posés dont un tabouret dans l'ancienne troisième pièce (aujourd'hui en partie salle d'eau), apparences des deux joueurs. |
| `acte1-fini.json`, `acte2-milieu.json`, `acte3-fini.json` | Les plus avancées que les tests de la 0.22.0 savent produire (les actes joués par la simulation, partie de l'acte 1 posée par raccourci).                              |

Les fichiers sont fabriqués par de petits tests jetables lancés dans un arbre de travail de la 0.22.0 (copies de `acte-1-aubrune.test.ts` et `actes-2-3-aubrune.test.ts` avec un `writeFileSync(JSON.stringify(sim.world))` aux bons endroits, plus la pose de meubles et le semis par les aides de `pose-maison.test.ts` et `recolte.test.ts`). Ne pas les régénérer avec le code actuel: ils doivent rester ceux de la 0.22.0.
