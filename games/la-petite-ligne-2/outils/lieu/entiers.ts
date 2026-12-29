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
import { restesDe, VERROU_TYPE } from './verrous.ts';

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

/** Le code sans ses commentaires en lignes entières: les retoucher ne change rien à ce qu'il fabrique. */
function codeSeul(texte: string): string {
  const gardees: string[] = [];
  let commentaire = false;
  for (const ligne of texte.split(/\r?\n/)) {
    const nue = ligne.trim();
    if (commentaire || nue.startsWith('/*')) {
      commentaire = !nue.endsWith('*/');
      continue;
    }
    if (nue !== '' && !nue.startsWith('//')) gardees.push(ligne.trimEnd());
  }
  return gardees.join('\n');
}

/**
 * Empreinte de la chaîne telle qu'elle est sur le disque: son code (allègement compris), et les constantes du jeu qu'il
 * écrit dans la carte (la hauteur d'un repère), lues dans les schémas qu'il importe.
 */
export function empreinteDeLaChaine(paquet: string): string {
  const outils = path.join(paquet, 'outils');
  const dossier = path.join(outils, 'lieu');
  const chaine = existsSync(dossier)
    ? readdirSync(dossier)
        .filter((name) => name.endsWith('.ts'))
        .sort()
        .map((name) => path.join('lieu', name))
    : [];
  const lignes: string[] = [];
  const constantes = new Set<string>();
  for (const chemin of [...chaine, 'notes-de-production.ts', 'plan-vers-lieu.ts']) {
    const file = path.join(outils, chemin);
    if (!existsSync(file)) continue;
    const code = codeSeul(readFileSync(file, 'utf8'));
    lignes.push(`${path.basename(chemin)} ${sha(code)}`);
    for (const [, schema] of code.matchAll(
      /import\s+\{[^}]*\}\s+from\s+'(?:\.\.\/)+(src\/donnees\/schemas\/[^']+)'/g,
    ))
      if (schema !== undefined) constantes.add(schema);
  }
  for (const chemin of [...constantes].sort()) {
    const file = path.join(paquet, chemin);
    if (existsSync(file)) lignes.push(`${chemin} ${sha(codeSeul(readFileSync(file, 'utf8')))}`);
  }
  return sha(lignes.join('\n'));
}

/** Tous les textes d'un JSON: parmi eux, les meubles et les modèles qu'il cite. */
function motsDe(data: unknown, mots: Set<string>): void {
  if (typeof data === 'string') mots.add(data);
  else if (typeof data === 'object' && data !== null)
    for (const valeur of Object.values(data)) motsDe(valeur, mots);
}

/**
 * Empreinte de tout ce dont dépendent le plan, la carte et les pièces d'un lieu (`chargerContexte`):
 * son plan, ses bâtiments, les ensembles, ce que la chaîne lit des fiches de meubles et du catalogue
 * des décors QU'IL CITE ou que la chaîne nomme d'elle-même (`verrous.ts`), et cette chaîne. Les règles des voies et des trottoirs n'y sont pas:
 * elles refusent un plan, elles n'écrivent rien dans la carte. À prendre AVANT de fabriquer: une
 * source retouchée entre-temps donne une copie périmée, jamais une vieille copie crue fraîche.
 * `aVenir`: textes du plan qu'on va écrire avec la fabrication, par chemin relatif au plan.
 * `chaine`: pour signer, celle que le processus a chargée (`chaine.ts`); pour lire, celle du disque.
 */
export function empreinteDesSources(
  lieu: string,
  paquet: string,
  aVenir: ReadonlyMap<string, string> = new Map(),
  chaine: string = empreinteDeLaChaine(paquet),
): string {
  const lignes: string[] = [`chaîne ${chaine}`];
  const cites = new Set<string>([VERROU_TYPE]);
  const plan = path.join(paquet, PLAN(lieu));
  for (const chemin of [...new Set([...jsonDe(plan), ...aVenir.keys()])].sort()) {
    const texte = aVenir.get(chemin) ?? readFileSync(path.join(plan, chemin), 'utf8');
    lignes.push(`plan/${chemin} ${sha(texte)}`);
    // Un plan illisible se refuse à la fabrication: ici, son texte suffit.
    try {
      motsDe(JSON.parse(texte), cites);
    } catch {
      continue;
    }
  }
  for (const dossier of [`donnees/lieux/${lieu}/batiments`, 'donnees-src/ensembles'])
    for (const chemin of jsonDe(path.join(paquet, dossier)))
      lignes.push(`${dossier}/${chemin} ${sha(readFileSync(path.join(paquet, dossier, chemin)))}`);
  // D'une fiche de meuble, seuls comptent ces champs: un nom ou un prix changé ne périme rien.
  const meubles = path.join(paquet, 'donnees', 'commun', 'meubles');
  for (const chemin of jsonDe(meubles)) {
    if (!cites.has(chemin.slice(0, -'.json'.length))) continue;
    const fiche = JSON.parse(readFileSync(path.join(meubles, chemin), 'utf8')) as unknown;
    const lus = ['model', 'size', 'solid'].map((cle) => champ(fiche, cle) ?? null);
    lignes.push(`meubles/${chemin} ${JSON.stringify(lus)}`);
    const modele = champ(fiche, 'model');
    if (typeof modele === 'string') cites.add(modele);
  }
  const decors = path.join(paquet, 'assets', 'commun', 'decors', 'decors.json');
  if (existsSync(decors)) {
    const modeles = champ(JSON.parse(readFileSync(decors, 'utf8')) as unknown, 'models');
    for (const id of [...cites]) cites.add(restesDe(id));
    const presents = Object.keys(modeles ?? {}).filter((id) => cites.has(id));
    lignes.push(`décors ${presents.sort().join(' ')}`);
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

export interface CopieEntiere {
  readonly etat: EtatEntiers;
  /** Textes par chemin, si la copie va avec ses sources; vide sinon. */
  readonly textes: ReadonlyMap<string, string>;
  /** Textes intacts d'une copie périmée: ceux de la dernière fabrication, à n'ouvrir que pour corriger. */
  readonly anciens: ReadonlyMap<string, string>;
}

/** La copie entière d'un lieu et son état. */
export function lireEntiers(lieu: string, paquet: string): CopieEntiere {
  const dossier = dossierEntier(lieu, paquet);
  const vide: ReadonlyMap<string, string> = new Map();
  if (!existsSync(dossier)) return { etat: 'absente', textes: vide, anciens: vide };
  const textes = new Map<string, string>();
  try {
    const lue = JSON.parse(readFileSync(path.join(dossier, EMPREINTE), 'utf8')) as {
      sources?: unknown;
      textes?: Record<string, unknown>;
    };
    for (const [chemin, attendue] of Object.entries(lue.textes ?? {})) {
      const texte = readFileSync(path.join(dossier, chemin), 'utf8');
      if (sha(texte) !== attendue) return { etat: 'périmée', textes: vide, anciens: vide };
      textes.set(chemin, texte);
    }
    if (textes.has('plan.json'))
      return lue.sources === empreinteDesSources(lieu, paquet)
        ? { etat: 'fraîche', textes, anciens: vide }
        : { etat: 'périmée', textes: vide, anciens: textes };
  } catch {
    // Empreinte absente ou coupée, texte disparu: une écriture interrompue.
  }
  return { etat: 'périmée', textes: vide, anciens: vide };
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
  /**
   * Parmi eux, ceux dont la dernière fabrication est intacte, et ses contenus par chemin: l'Atelier
   * les ouvre pour corriger ce qui empêche de refabriquer. Personne d'autre n'y croit.
   */
  readonly anciens?: Readonly<Record<string, Readonly<Record<string, unknown>>>>;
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

const COUVERTS = [
  /^\.atelier\/lieux\/[^/]+\/empreinte\.json$/,
  /^donnees-src\/lieux\/[^/]+\/(plan\/|lot\.json$)/,
  /^donnees-src\/ensembles\//,
  /^donnees\/commun\/meubles\//,
  /^donnees\/lieux\/[^/]+\/batiments\//,
  /^assets\/commun\/decors\/decors\.json$/,
  /^outils\/(lieu\/|(notes-de-production|plan-vers-lieu)\.ts$)/,
  /^src\/donnees\/schemas\//,
];

/**
 * Ce fichier du paquet (chemin relatif) peut-il changer les textes entiers d'un lieu ? Tout ce que
 * couvre l'empreinte (`empreinteDesSources`), et l'empreinte elle-même.
 */
export function toucheLesEntiers(chemin: string): boolean {
  const relatif = chemin.split(path.sep).join('/');
  return COUVERTS.some((motif) => motif.test(relatif));
}

/** Les textes entiers de tous les lieux à lots montés dans ce paquet. */
export function entiersDuPaquet(paquet: string): Entiers {
  const fichiers: Record<string, unknown> = {};
  const manques: Record<string, string> = {};
  const anciens: Record<string, Record<string, unknown>> = {};
  const lieux = path.join(paquet, 'donnees', 'lieux');
  for (const lieu of lieuxMontes(paquet)) {
    const copie = lireEntiers(lieu, paquet);
    const contenus = (textes: ReadonlyMap<string, string>): Record<string, unknown> =>
      Object.fromEntries(
        [...textes]
          .filter(([chemin]) => existsSync(path.join(lieux, lieu, chemin)))
          .map(([chemin, texte]) => [`lieux/${lieu}/${chemin}`, JSON.parse(texte) as unknown]),
      );
    if (copie.etat !== 'fraîche') manques[lieu] = direEntiers(lieu, copie.etat);
    if (copie.anciens.size > 0) anciens[lieu] = contenus(copie.anciens);
    Object.assign(fichiers, contenus(copie.textes));
  }
  return { fichiers, manques, ...(Object.keys(anciens).length === 0 ? {} : { anciens }) };
}
