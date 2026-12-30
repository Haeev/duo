/**
 * Crochets de chargement de Node pour lire le code du jeu tel quel depuis un outil en ligne de
 * commande. Le jeu est écrit pour Vite: imports relatifs sans extension, propriétés de paramètre
 * (`constructor(readonly x)`, que l'effacement simple des types refuse) et JSON importé sans
 * attribut. Ces crochets complètent l'extension, transforment le TypeScript et servent le JSON
 * comme un module. Ils déplient aussi `import.meta.glob` sur des JSON d'un dossier voisin, chargés
 * d'emblée (`eager`, export par défaut): la seule forme qu'un outil sache lire. Synchrones (`registerHooks`): rien ne tourne dans un autre fil.
 *
 * À importer avant tout module du jeu, par un `import()` dynamique (les imports statiques sont
 * résolus avant le corps du fichier).
 */
import { existsSync, globSync, readFileSync } from 'node:fs';
import { registerHooks, stripTypeScriptTypes } from 'node:module';
import { fileURLToPath } from 'node:url';

let installe = false;

function existe(url: string): boolean {
  try {
    return existsSync(fileURLToPath(url));
  } catch {
    return false;
  }
}

const GLOB_JSON =
  /import\.meta\.glob(?:<\w+>)?\(\s*'(\.\/[^']+\.json)',\s*\{\s*eager: true,\s*import: 'default',?\s*\},?\s*\)/g;

/** Remplace chaque glob de JSON par l'objet que Vite aurait écrit: `{ './dossier/a.json': ... }`. */
function deplierGlobs(code: string, url: string): string {
  return code.replace(GLOB_JSON, (_appel, motif: string) => {
    const fichiers = globSync(motif, { cwd: fileURLToPath(new URL('.', url)) })
      .map((f) => `./${f.replaceAll('\\', '/').replace(/^\.\//, '')}`)
      .sort();
    const entrees = fichiers.map(
      (f) => `${JSON.stringify(f)}: ${readFileSync(fileURLToPath(new URL(f, url)), 'utf8')}`,
    );
    return `({ ${entrees.join(', ')} })`;
  });
}

/** Installe les crochets une seule fois (sans effet au second appel). */
export function installerCrochets(): void {
  if (installe) return;
  installe = true;
  // `stripTypeScriptTypes` se dit expérimental à chaque appel: l'avertissement n'apprend rien ici.
  const avertir = process.emitWarning.bind(process);
  process.emitWarning = (warning: string | Error, ...rest: unknown[]): void => {
    if (String(warning).includes('stripTypeScriptTypes')) return;
    Reflect.apply(avertir, process, [warning, ...rest]);
  };
  registerHooks({
    resolve(specifier, context, nextResolve) {
      const relatif = specifier.startsWith('./') || specifier.startsWith('../');
      const parent = context.parentURL;
      if (relatif && parent?.endsWith('.ts') === true && !/\.[a-z]+$/i.test(specifier)) {
        for (const suffixe of ['.ts', '/index.ts']) {
          const url = new URL(specifier + suffixe, parent).href;
          if (existe(url)) return { url, format: 'module', shortCircuit: true };
        }
      }
      return nextResolve(specifier, context);
    },
    load(url, context, nextLoad) {
      if (url.startsWith('file:') && !url.includes('/node_modules/')) {
        if (url.endsWith('.ts')) {
          const code = deplierGlobs(readFileSync(fileURLToPath(url), 'utf8'), url);
          return {
            format: 'module',
            source: stripTypeScriptTypes(code, { mode: 'transform', sourceUrl: url }),
            shortCircuit: true,
          };
        }
        if (url.endsWith('.json')) {
          const texte = readFileSync(fileURLToPath(url), 'utf8');
          return {
            format: 'module',
            source: `export default ${texte};`,
            shortCircuit: true,
          };
        }
      }
      return nextLoad(url, context);
    },
  });
}
