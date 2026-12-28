/**
 * Les fichiers de données du démarrage, par chemin relatif à `donnees/` (`commun/objets.json`,
 * `lieux/essai-gare/lieu.json`). Un lieu qui a ses lots (`outils/lots-lieux.ts`) n'y a que sa fiche
 * `lieu.json`; le reste se charge à l'arrivée (`lots.ts`). `charger.ts` reçoit une simple table, ce
 * qui le rend testable avec des données fabriquées.
 */
import files from 'virtual:lots/fiches';
import { dataTable } from './lots';

export const DATA_FILES: Readonly<Record<string, unknown>> = dataTable(files);
