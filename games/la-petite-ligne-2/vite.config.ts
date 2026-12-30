import { createHash } from 'node:crypto';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { defineConfig, type Plugin } from 'vite';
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
 */
const STARTUP_BUDGET = 2_700_000; // relevé: 2 676 346 en 8 lots (2026-12-28)

/** Un son, une image ou un modèle recopié en texte: un tiers plus lourd, et lu dès le démarrage. */
const EMBEDDED_MEDIA = /data:([\w/.+-]+);base64,[A-Za-z0-9+/=]{64}/;

interface Chunk {
  readonly fileName: string;
  readonly code: string;
  readonly isEntry: boolean;
  readonly imports: readonly string[];
}

/** Le lot principal et tout ce qu'il importe d'office, de proche en proche. */
function startupChunks(chunks: readonly Chunk[]): Set<Chunk> {
  const byFile = new Map(chunks.map((chunk) => [chunk.fileName, chunk]));
  const startup = new Set(chunks.filter((chunk) => chunk.isEntry));
  for (const chunk of startup)
    for (const file of chunk.imports) {
      const imported = byFile.get(file);
      if (imported !== undefined) startup.add(imported);
    }
  return startup;
}

const weightOf = (chunks: Iterable<Chunk>): number =>
  [...chunks].reduce((sum, chunk) => sum + Buffer.byteLength(chunk.code), 0);

function codeBudget(): Plugin {
  return {
    name: 'lpl-budget-code',
    apply: 'build',
    generateBundle(_options, bundle) {
      const chunks = Object.values(bundle).filter((output) => output.type === 'chunk');
      for (const output of Object.values(bundle)) {
        const text = output.type === 'chunk' ? output.code : output.source;
        if (output.type === 'asset' && !output.fileName.endsWith('.css')) continue;
        const media = EMBEDDED_MEDIA.exec(typeof text === 'string' ? text : text.toString());
        if (media !== null)
          this.error(`« ${output.fileName} »: média ${media[1] ?? ''} recopié en base64.`);
      }
      for (const output of chunks) {
        const size = Buffer.byteLength(output.code);
        const budget = CODE_BUDGET[output.name] ?? OTHER_CHUNK_BUDGET;
        if (size > budget)
          this.error(
            `Lot « ${output.name} »: ${String(size)} octets, budget ${String(budget)} (vite.config.ts).`,
          );
      }
      const startup = startupChunks(chunks);
      const total = weightOf(startup);
      if (total > STARTUP_BUDGET)
        this.error(
          `Démarrage: ${String(total)} octets en ${String(startup.size)} lots, budget ${String(STARTUP_BUDGET)} (vite.config.ts).`,
        );
    },
    // Relevé à chaque fabrication, sur les fichiers écrits: Vite complète les lots après le contrôle
    // ci-dessus (adresses des lots tardifs), qui en compte donc environ 3 000 octets de moins.
    writeBundle(_options, bundle) {
      const startup = startupChunks(
        Object.values(bundle).filter((output) => output.type === 'chunk'),
      );
      const total = weightOf(startup);
      this.info(
        `démarrage: ${String(total)} octets écrits en ${String(startup.size)} lots, marge ${String(STARTUP_BUDGET - total)} sur ${String(STARTUP_BUDGET)}`,
      );
    },
  };
}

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
  plugins: [placeLots(), withoutProductionNotes(), codeBudget()],
  server: { port: 5173 },
  // Aucun petit fichier recopié dans le code (seuil par défaut de Vite: 4 Ko): tous sont servis.
  build: { target: 'es2024', assetsInlineLimit: 0 },
});
