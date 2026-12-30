import { createHash } from 'node:crypto';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';
import { codeBudget } from './outils/budget-code.ts';
import { placeLots } from './outils/lots-lieux.ts';
import { withoutProductionNotes } from './outils/notes-de-production.ts';

/**
 * Empreinte de la fabrication: sources, données et manifeste du jeu. Deux fabrications différentes
 * sous le même numéro de version n'ont pas la même: l'hôte et l'invité la comparent avant de
 * jouer (`src/reseau/compatibilite.ts`, ADR 0006).
 */
function buildFingerprint(root: string, entries: readonly string[]): string {
  const files: string[] = [];
  for (const entry of entries) {
    const full = path.join(root, entry);
    if (statSync(full).isFile()) files.push(entry);
    else
      for (const item of readdirSync(full, { recursive: true, withFileTypes: true }))
        if (item.isFile())
          files.push(
            path.relative(root, path.join(item.parentPath, item.name)).split(path.sep).join('/'),
          );
  }
  const hash = createHash('sha256');
  for (const file of files.sort()) {
    hash.update(`${file}\n`);
    hash.update(readFileSync(path.join(root, file)));
  }
  return hash.digest('hex').slice(0, 16);
}

/**
 * Budget du code fabriqué par lot (octets après minification): relevé plus environ 15 %. Les
 * fiches de données (`donnees/**`, plan d'Aubrune compris) ont leur lot « fichiers », lu en entier
 * au chargement avant le contenu (`src/main.ts`, découpage du 2026-12-04); les portraits dessinés
 * ont le leur. Un lieu qui a un `lot.json` a les siens (`outils/lots-lieux.ts`). Dépasser arrête la fabrication: on décide (découper, charger à la demande) ou on
 * relève le budget en le disant. Les autres familles: `tests/poids-paquet.test.ts`.
 */
const CODE_BUDGET: Readonly<Record<string, number>> = {
  index: 2_700_000, // relevé: 2 316 342 (2026-12-04), plafond = relevé + 15 %, arrondi aux 50 000
  fichiers: 1_840_000, // relevé: 1 599 660 (2026-12-04)
  'portraits-dessins': 2_650_000, // relevé: 2 308 720
  // Lots d'un lieu, chargés à l'arrivée (ADR 0029): relevés lieu monté, même règle.
  'fiches-hautefonte': 600_000, // relevé: 514 811 (2026-12-28)
  'portraits-hautefonte': 450_000, // relevé: 350 537 (2026-12-28)
};
/**
 * Tout autre lot (sonde d'essai, mémoire, fiches partagées entre le lot principal et « fichiers »,
 * nommé par Rolldown d'après son premier module): petit par construction.
 */
const OTHER_CHUNK_BUDGET = 256 * 1024;
/**
 * Budget du démarrage: le lot principal et tout ce qu'il importe d'office. Découper un lot en
 * morceaux toujours chargés ne l'allège pas (ADR 0029). Provisoire, valeur à valider par le client.
 * Relevé d'origine: 2 676 346 en 8 lots (2026-12-28), pris AVANT que Vite complète les lots (environ
 * 3 200 octets de moins que les fichiers écrits). Depuis le 2026-12-30, le refus et le relevé imprimé
 * lisent les fichiers écrits: plus sévère, à plafond égal (décision de la maître).
 */
const STARTUP_BUDGET = 2_700_000;
/**
 * Demandés à part, mais attendus avant la première image (`src/main.ts`, `src/rendu/lieu/decors.ts`):
 * chacun a son plafond plus haut; leur somme avec le démarrage se dit à chaque fabrication (GW05).
 */
const AWAITED_CHUNKS: readonly string[] = ['fichiers', 'portraits-dessins', 'numeros-de-piece'];
const LOTS = { chunks: CODE_BUDGET, other: OTHER_CHUNK_BUDGET, awaited: AWAITED_CHUNKS };

// base './': le jeu est servi depuis un sous-dossier (duo-game:// dans Duo, /jeu/ dans le faux hôte).
export default defineConfig({
  base: './',
  define: {
    __LPL_BUILD_FINGERPRINT__: JSON.stringify(
      buildFingerprint(path.dirname(fileURLToPath(import.meta.url)), [
        'src',
        'donnees',
        'duo-game.json',
      ]),
    ),
  },
  plugins: [
    placeLots(),
    withoutProductionNotes(),
    codeBudget({ ...LOTS, startup: STARTUP_BUDGET }),
  ],
  server: { port: 5173 },
  // Aucun petit fichier recopié dans le code (seuil par défaut de Vite: 4 Ko): tous sont servis.
  build: { target: 'es2024', assetsInlineLimit: 0 },
});
