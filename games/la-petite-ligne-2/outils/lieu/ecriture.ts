/**
 * Écrire plusieurs fichiers d'un bloc: tout, ou rien. Chaque texte s'écrit d'abord à côté de sa
 * place, puis les renommages se suivent. Si l'un est refusé (Windows: un antivirus ou un éditeur
 * tient le fichier), ceux déjà faits sont défaits et rien ne traîne: un plan n'est jamais laissé
 * sans sa fabrication.
 */
import { existsSync, mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';

/** Un fichier tenu un instant se libère d'ordinaire: on réessaie avant de renoncer. */
const REESSAIS = { nombre: 10, attenteMs: 50 } as const;
const PASSAGERS = new Set(['EPERM', 'EBUSY', 'EACCES']);

const codeDe = (error: unknown): string =>
  error instanceof Error && 'code' in error ? String(error.code) : 'erreur';

function attendre(ms: number): void {
  Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms);
}

function renommer(de: string, vers: string): void {
  for (let essai = 1; ; essai++)
    try {
      renameSync(de, vers);
      return;
    } catch (error) {
      if (essai >= REESSAIS.nombre || !PASSAGERS.has(codeDe(error))) throw error;
      attendre(REESSAIS.attenteMs);
    }
}

/** Écrit `textes` (par chemin complet, dans l'ordre), puis retire `retraits`. Lève si rien n'a pu changer. */
export function ecrireTout(
  textes: ReadonlyMap<string, string>,
  retraits: readonly string[] = [],
): void {
  const essais = [...textes].map(([file, texte]) => ({ file, texte, essai: `${file}.essai` }));
  const faits: { readonly file: string; readonly avant: Buffer | null }[] = [];
  let enCours = '';
  try {
    for (const { file, texte, essai } of essais) {
      enCours = file;
      mkdirSync(path.dirname(file), { recursive: true });
      writeFileSync(essai, texte);
    }
    for (const { file, essai } of essais) {
      enCours = file;
      const avant = existsSync(file) ? readFileSync(file) : null;
      renommer(essai, file);
      faits.push({ file, avant });
    }
  } catch (error) {
    const perdus: string[] = [];
    for (const { file, avant } of faits.reverse())
      try {
        if (avant === null) rmSync(file, { force: true });
        else writeFileSync(file, avant);
      } catch {
        perdus.push(file);
      }
    for (const { essai } of essais) rmSync(essai, { force: true });
    throw new Error(
      `${enCours}: écriture refusée (${codeDe(error)}); ${
        perdus.length === 0
          ? 'rien n’a changé, réessaie une fois le fichier libéré'
          : `à vérifier, l’ancien texte n’a pas pu être remis: ${perdus.join(', ')}`
      }`,
      { cause: error },
    );
  }
  for (const file of retraits) rmSync(file, { force: true });
}
