// Deux Duo dans le même essai: celui d'aujourd'hui, et le 0.4.0 posé par scripts/essais-0-4-0.mjs dans un dossier
// temporaire. Chaque fichier garde les paquets de sa propre version.
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const app = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const repo = path.resolve(app, '../..');
const old = process.env.DUO_0_4_0 ?? '';
if (old === '') throw new Error('à lancer par scripts/essais-0-4-0.mjs');

const PREFIX = 'duo-0-4-0/';
const PACKAGE = /^@duo\/([a-z-]+)(\/sim)?$/;

export default {
  root: app,
  define: { DUO_TEST: 'true' },
  server: { fs: { strict: false } },
  plugins: [
    {
      name: 'duo-0-4-0',
      enforce: 'pre',
      resolveId(source, importer) {
        if (source.startsWith(PREFIX))
          return path.join(old, 'apps/duo/src', `${source.slice(PREFIX.length)}.ts`);
        if (importer === undefined || !importer.startsWith(old + path.sep)) return null;
        const own = PACKAGE.exec(source);
        if (own !== null)
          return path.join(old, 'packages', own[1], 'src', own[2] ? 'sim/index.ts' : 'index.ts');
        if (source.startsWith('.') || path.isAbsolute(source)) return null;
        // Bibliothèques tierces: celles d'aujourd'hui, installées à la même place.
        return this.resolve(source, path.join(repo, path.relative(old, importer)), {
          skipSelf: true,
        });
      },
    },
  ],
  test: { include: ['tests/avec-0-4-0/*.essai.ts'], environment: 'node' },
};
