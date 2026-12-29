/**
 * Écrire plusieurs fichiers d'un bloc: tout, ou rien. Chaque texte s'écrit d'abord à côté de sa
 * place, puis les renommages et les retraits se suivent. Si l'un est refusé (Windows: un antivirus ou un éditeur
 * tient le fichier), ceux déjà faits sont défaits et rien ne traîne: un plan n'est jamais laissé
 * sans sa fabrication.
 */
import {
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  renameSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import path from 'node:path';

/** Un fichier tenu un instant se libère d'ordinaire: on réessaie avant de renoncer. */
const REESSAIS = { nombre: 10, attenteMs: 50 } as const;
const PASSAGERS = new Set(['EPERM', 'EBUSY', 'EACCES']);

const codeDe = (error: unknown): string =>
  error instanceof Error && 'code' in error ? String(error.code) : 'erreur';

function attendre(ms: number): void {
  Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms);
}

/** Fait un geste sur le disque, en le retentant tant que le fichier est tenu. */
export function insister(geste: () => void): void {
  for (let essai = 1; ; essai++)
    try {
      geste();
      return;
    } catch (error) {
      if (essai >= REESSAIS.nombre || !PASSAGERS.has(codeDe(error))) throw error;
      attendre(REESSAIS.attenteMs);
    }
}

const retirer = (file: string): void => {
  insister(() => {
    rmSync(file, { force: true });
  });
};

/** Fait le geste sur chaque fichier et rend ceux où il a échoué. */
function echecs(files: readonly string[], geste: (file: string) => void): string[] {
  return files.filter((file) => {
    try {
      geste(file);
      return false;
    } catch {
      return true;
    }
  });
}

/** Des dossiers et leurs textes JSON, par chemin complet, à l'instant où on les lit. */
export interface Photo {
  readonly dossiers: readonly string[];
  readonly textes: ReadonlyMap<string, string>;
}

/** Prend les textes de ces dossiers: à faire AVANT de les lire pour les modifier. */
export function photographier(dossiers: readonly string[]): Photo {
  const textes = new Map<string, string>();
  for (const dossier of dossiers) {
    if (!existsSync(dossier)) continue;
    for (const e of readdirSync(dossier, { recursive: true, withFileTypes: true })) {
      if (!e.isFile() || !e.name.endsWith('.json')) continue;
      const file = path.join(e.parentPath, e.name);
      textes.set(file, readFileSync(file, 'utf8'));
    }
  }
  return { dossiers, textes };
}

/**
 * Ce qu'un autre programme (éditeur, git, `pnpm lieu`) a changé depuis la photo, une faute par
 * fichier: écrire par-dessus effacerait sa retouche sans rien dire.
 */
export function retouchesDepuis(photo: Photo, paquet: string): string[] {
  const { textes } = photographier(photo.dossiers);
  return [...new Set([...photo.textes.keys(), ...textes.keys()])]
    .filter((file) => textes.get(file) !== photo.textes.get(file))
    .sort()
    .map(
      (file) =>
        `${path.relative(paquet, file).split(path.sep).join('/')}: retouché pendant l’enregistrement; rien n’est écrit, recommence`,
    );
}

/** Écrit `textes` (par chemin complet, dans l'ordre) et retire `retraits`. Lève si tout n'a pu se faire. */
export function ecrireTout(
  textes: ReadonlyMap<string, string>,
  retraits: readonly string[] = [],
): void {
  const essaiDe = (file: string): string => `${file}.essai`;
  const avant = new Map<string, Buffer | null>();
  let enCours = '';
  const garder = (file: string): void => {
    enCours = file;
    avant.set(file, existsSync(file) ? readFileSync(file) : null);
  };
  try {
    for (const [file, texte] of textes) {
      enCours = file;
      mkdirSync(path.dirname(file), { recursive: true });
      writeFileSync(essaiDe(file), texte);
    }
    for (const file of textes.keys()) {
      garder(file);
      insister(() => {
        renameSync(essaiDe(file), file);
      });
    }
    for (const file of retraits) {
      garder(file);
      retirer(file);
    }
  } catch (error) {
    const perdus = echecs([...avant.keys()].reverse(), (file) => {
      const ancien = avant.get(file) ?? null;
      const present = existsSync(file) ? readFileSync(file) : null;
      if (ancien === null) {
        if (present !== null) retirer(file);
      } else if (present?.equals(ancien) !== true) writeFileSync(file, ancien);
    });
    const restes = echecs(
      [...textes.keys()].map(essaiDe).filter((file) => existsSync(file)),
      retirer,
    );
    throw new Error(
      [
        `${enCours}: écriture refusée (${codeDe(error)})`,
        perdus.length === 0
          ? 'rien n’a changé, réessaie une fois le fichier libéré'
          : `à vérifier, l’ancien texte n’a pas pu être remis: ${perdus.join(', ')}`,
        ...(restes.length === 0 ? [] : [`à effacer à la main: ${restes.join(', ')}`]),
      ].join('; '),
      { cause: error },
    );
  }
}
