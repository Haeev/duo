/**
 * Les textes ENTIERS d'un lieu à lots (ADR 0029). `donnees/lieux/<lieu>/` ne reçoit de son plan, de
 * sa carte et de ses pièces que ce que le jeu lit; le studio (l'Atelier, `pnpm pourquoi`) a besoin du
 * reste (pièces nommées, « pourquoi »). `pnpm lieu` l'écrit dans `.atelier/lieux/<lieu>/`: un état
 * local, ni livré ni versionné, donc à ne croire que s'il va avec le plan. `empreinte.json`, écrite
 * en dernier, dit de quel plan et de quels textes il s'agit.
 */
import { createHash } from 'node:crypto';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';

const EMPREINTE = 'empreinte.json';

/** Un lieu qui a ses lots: ses fiches ont leur propre budget, on ne lui livre que ce que le jeu lit. */
export function aSesLots(lieu: string, paquet: string): boolean {
  return existsSync(path.join(paquet, 'donnees-src', 'lieux', lieu, 'lot.json'));
}

export function dossierEntier(lieu: string, paquet: string): string {
  return path.join(paquet, '.atelier', 'lieux', lieu);
}

const sha = (texte: string | Buffer): string => createHash('sha256').update(texte).digest('hex');

/** Fichiers JSON d'un dossier et de ses sous-dossiers, en chemins relatifs, triés. */
function jsonDe(dossier: string): string[] {
  if (!existsSync(dossier)) return [];
  return readdirSync(dossier, { recursive: true, withFileTypes: true })
    .filter((e) => e.isFile() && e.name.endsWith('.json'))
    .map((e) => path.relative(dossier, path.join(e.parentPath, e.name)).split(path.sep).join('/'))
    .sort();
}

/** Empreinte du plan en données: tout ce que `pnpm lieu` lit de `donnees-src/lieux/<lieu>/plan/`. */
function empreinteDuPlan(lieu: string, paquet: string): string {
  const dossier = path.join(paquet, 'donnees-src', 'lieux', lieu, 'plan');
  return sha(
    jsonDe(dossier)
      .map((chemin) => `${chemin} ${sha(readFileSync(path.join(dossier, chemin)))}\n`)
      .join(''),
  );
}

/** Les fichiers à écrire dans `dossierEntier`, l'empreinte à la fin. */
export function avecEmpreinte(
  lieu: string,
  paquet: string,
  textes: ReadonlyMap<string, string>,
): Map<string, string> {
  const empreinte = {
    plan: empreinteDuPlan(lieu, paquet),
    textes: Object.fromEntries([...textes].map(([chemin, texte]) => [chemin, sha(texte)])),
  };
  return new Map([...textes, [EMPREINTE, `${JSON.stringify(empreinte, null, 1)}\n`]]);
}

export type EtatEntiers = 'fraîche' | 'absente' | 'périmée';

/** L'état de la copie d'un lieu, et ses textes par chemin si elle va avec le plan. */
export function lireEntiers(
  lieu: string,
  paquet: string,
): { readonly etat: EtatEntiers; readonly textes: ReadonlyMap<string, string> } {
  const dossier = dossierEntier(lieu, paquet);
  const textes = new Map<string, string>();
  if (!existsSync(dossier)) return { etat: 'absente', textes };
  try {
    const lue = JSON.parse(readFileSync(path.join(dossier, EMPREINTE), 'utf8')) as {
      plan?: unknown;
      textes?: Record<string, unknown>;
    };
    if (lue.plan !== empreinteDuPlan(lieu, paquet)) return { etat: 'périmée', textes: new Map() };
    for (const [chemin, attendue] of Object.entries(lue.textes ?? {})) {
      const texte = readFileSync(path.join(dossier, chemin), 'utf8');
      if (sha(texte) !== attendue) return { etat: 'périmée', textes: new Map() };
      textes.set(chemin, texte);
    }
  } catch {
    // Empreinte absente ou coupée, texte disparu: une écriture interrompue.
    return { etat: 'périmée', textes: new Map() };
  }
  return { etat: textes.has('plan.json') ? 'fraîche' : 'périmée', textes };
}

/** Ce qu'il faut faire d'une copie qu'on ne peut pas croire. */
export function direEntiers(lieu: string, etat: EtatEntiers): string {
  return `lieu ${lieu}: la copie entière du plan et de la carte (.atelier/lieux/${lieu}/) est ${etat}; lance « pnpm lieu ${lieu} »`;
}

export interface Entiers {
  /** Contenus entiers des lieux montés, par chemin relatif à `donnees/`. */
  readonly fichiers: Readonly<Record<string, unknown>>;
  /** Lieux montés dont la copie manque ou est périmée: ce qu'il faut lancer, par lieu. */
  readonly manques: Readonly<Record<string, string>>;
}

/** Les textes entiers de tous les lieux à lots montés dans ce paquet. */
export function entiersDuPaquet(paquet: string): Entiers {
  const fichiers: Record<string, unknown> = {};
  const manques: Record<string, string> = {};
  const lieux = path.join(paquet, 'donnees', 'lieux');
  for (const lieu of existsSync(lieux) ? readdirSync(lieux).sort() : []) {
    if (!aSesLots(lieu, paquet) || !existsSync(path.join(lieux, lieu, 'carte.json'))) continue;
    const { etat, textes } = lireEntiers(lieu, paquet);
    if (etat !== 'fraîche') manques[lieu] = direEntiers(lieu, etat);
    for (const [chemin, texte] of textes)
      if (existsSync(path.join(lieux, lieu, chemin)))
        fichiers[`lieux/${lieu}/${chemin}`] = JSON.parse(texte) as unknown;
  }
  return { fichiers, manques };
}
