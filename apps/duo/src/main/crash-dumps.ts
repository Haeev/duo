// Rapports de plantage natifs: gardés sur cet ordinateur, jamais envoyés, et supprimés au bout de trente
// jours (ADR 0015, point 3). Ils contiennent de la mémoire du processus.
import { readdir, rm, stat } from 'node:fs/promises';
import path from 'node:path';
import { isAbsent, watch } from './data/safe-write';

const KEEP_MS = 30 * 86_400_000;

/** Efface les rapports trop vieux de `dir`, sous-dossiers compris; rend leur nombre. */
export async function pruneCrashDumps(dir: string, now = Date.now()): Promise<number> {
  let names: string[];
  try {
    names = await watch(readdir(dir, { recursive: true }));
  } catch (error) {
    if (isAbsent(error)) return 0;
    throw error;
  }
  let removed = 0;
  for (const name of names) {
    // Crashpad range à côté de chaque rapport ses pièces du même nom.
    if (!/\.(?:dmp|meta|txt)$/i.test(name) || /settings\.dat$/i.test(name)) continue;
    const file = path.join(dir, name);
    const about = await watch(stat(file)).catch(() => null);
    if (about === null || !about.isFile() || now - about.mtimeMs <= KEEP_MS) continue;
    // Tenu, il attend le lancement suivant, sans retenir les autres.
    const gone = await watch(rm(file, { force: true })).then(
      () => true,
      () => false,
    );
    if (gone) removed += 1;
  }
  return removed;
}
