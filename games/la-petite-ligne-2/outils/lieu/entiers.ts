/**
 * Les textes ENTIERS d'un lieu à lots (ADR 0029). `donnees/lieux/<lieu>/` ne reçoit de son plan, de
 * sa carte et de ses pièces que ce que le jeu lit; le studio (l'Atelier, `pnpm pourquoi`) a besoin du
 * reste (pièces nommées, « pourquoi »). `pnpm lieu` l'écrit dans `.atelier/lieux/<lieu>/`: un état
 * local, ni livré ni versionné, donc à ne croire que s'il va avec ses sources. `empreinte.json`, écrite
 * en dernier, dit de quelles sources et de quels textes il s'agit.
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

const PLAN = (lieu: string): string => `donnees-src/lieux/${lieu}/plan`;

function champ(data: unknown, cle: string): unknown {
  return typeof data === 'object' && data !== null
    ? (data as Readonly<Record<string, unknown>>)[cle]
    : undefined;
}

/**
 * Empreinte de tout ce dont dépendent le plan, la carte et les pièces d'un lieu (`chargerContexte`):
 * son plan, ses bâtiments, les ensembles et les règles de pose, ce que la chaîne lit des fiches de
 * meubles et du catalogue des décors, et la chaîne elle-même. À prendre AVANT de fabriquer: une
 * source retouchée entre-temps donne une copie périmée, jamais une vieille copie crue fraîche.
 * `aVenir`: textes du plan qu'on va écrire avec la fabrication, par chemin relatif au plan.
 */
export function empreinteDesSources(
  lieu: string,
  paquet: string,
  aVenir: ReadonlyMap<string, string> = new Map(),
): string {
  const lignes: string[] = [];
  const entiers = (dossier: string, garder: (chemin: string) => boolean = () => true): void => {
    for (const chemin of jsonDe(path.join(paquet, dossier)).filter(garder))
      lignes.push(`${dossier}/${chemin} ${sha(readFileSync(path.join(paquet, dossier, chemin)))}`);
  };
  const plan = path.join(paquet, PLAN(lieu));
  for (const chemin of [...new Set([...jsonDe(plan), ...aVenir.keys()])].sort())
    lignes.push(
      `plan/${chemin} ${sha(aVenir.get(chemin) ?? readFileSync(path.join(plan, chemin)))}`,
    );
  entiers(`donnees/lieux/${lieu}/batiments`);
  entiers('donnees-src/ensembles');
  entiers('donnees-src/pose', (chemin) => chemin === 'voies.json' || chemin === 'rues.json');
  // D'une fiche de meuble, seuls comptent ces champs: un nom ou un prix changé ne périme rien.
  const meubles = path.join(paquet, 'donnees', 'commun', 'meubles');
  for (const chemin of jsonDe(meubles)) {
    const fiche = JSON.parse(readFileSync(path.join(meubles, chemin), 'utf8')) as unknown;
    const lus = ['model', 'size', 'solid'].map((cle) => champ(fiche, cle) ?? null);
    lignes.push(`meubles/${chemin} ${JSON.stringify(lus)}`);
  }
  const decors = path.join(paquet, 'assets', 'commun', 'decors', 'decors.json');
  if (existsSync(decors)) {
    const modeles = champ(JSON.parse(readFileSync(decors, 'utf8')) as unknown, 'models');
    lignes.push(`décors ${Object.keys(modeles ?? {}).join(' ')}`);
  }
  const outils = path.join(paquet, 'outils');
  const chaine = existsSync(path.join(outils, 'lieu'))
    ? readdirSync(path.join(outils, 'lieu'))
        .filter((name) => name.endsWith('.ts'))
        .sort()
        .map((name) => path.join('lieu', name))
    : [];
  for (const chemin of [...chaine, 'plan-vers-lieu.ts']) {
    const file = path.join(outils, chemin);
    // Fins de ligne à part: le même code sur les deux machines a la même empreinte.
    if (existsSync(file))
      lignes.push(`${path.basename(chemin)} ${sha(readFileSync(file, 'utf8').replace(/\r/g, ''))}`);
  }
  return sha(lignes.join('\n'));
}

/** Les fichiers à écrire dans `dossierEntier`, l'empreinte à la fin. */
export function avecEmpreinte(
  sources: string,
  textes: ReadonlyMap<string, string>,
): Map<string, string> {
  const empreinte = {
    sources,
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
      sources?: unknown;
      textes?: Record<string, unknown>;
    };
    if (lue.sources !== empreinteDesSources(lieu, paquet))
      return { etat: 'périmée', textes: new Map() };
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

/** Les lieux à lots montés dans ce paquet. */
function lieuxMontes(paquet: string): string[] {
  const lieux = path.join(paquet, 'donnees', 'lieux');
  return (existsSync(lieux) ? readdirSync(lieux).sort() : []).filter(
    (lieu) => aSesLots(lieu, paquet) && existsSync(path.join(lieux, lieu, 'carte.json')),
  );
}

/**
 * Ce qui change dès que `entiersDuPaquet` rendrait autre chose: une session ouverte la compare avant
 * chaque commande, sans dépendre de ce que le système lui signale.
 */
export function etatDuPaquet(paquet: string): string {
  return lieuxMontes(paquet)
    .map((lieu) => {
      const empreinte = path.join(dossierEntier(lieu, paquet), EMPREINTE);
      const { etat } = lireEntiers(lieu, paquet);
      return `${lieu} ${etat} ${existsSync(empreinte) ? sha(readFileSync(empreinte)) : ''}`;
    })
    .join('\n');
}

/** Ce fichier du paquet (chemin relatif) peut-il changer les textes entiers d'un lieu ? */
export function toucheLesEntiers(chemin: string): boolean {
  return /^(\.atelier\/lieux\/[^/]+\/empreinte\.json$|donnees-src\/lieux\/[^/]+\/(plan\/|lot\.json$))/.test(
    chemin.split(path.sep).join('/'),
  );
}

/** Les textes entiers de tous les lieux à lots montés dans ce paquet. */
export function entiersDuPaquet(paquet: string): Entiers {
  const fichiers: Record<string, unknown> = {};
  const manques: Record<string, string> = {};
  const lieux = path.join(paquet, 'donnees', 'lieux');
  for (const lieu of lieuxMontes(paquet)) {
    const { etat, textes } = lireEntiers(lieu, paquet);
    if (etat !== 'fraîche') manques[lieu] = direEntiers(lieu, etat);
    for (const [chemin, texte] of textes)
      if (existsSync(path.join(lieux, lieu, chemin)))
        fichiers[`lieux/${lieu}/${chemin}`] = JSON.parse(texte) as unknown;
  }
  return { fichiers, manques };
}
