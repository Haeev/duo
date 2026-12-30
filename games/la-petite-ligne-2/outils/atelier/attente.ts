/**
 * Les opérations en attente d'une session de l'Atelier, gardées pour la suivante
 * (`.atelier/en-attente.json`), avec la branche où elles ont été faites. Le fichier vient peut-être
 * d'une autre version de l'outil: ce qui ne se comprend pas est mis de côté, jamais cru ni écrasé.
 * Celles qui tombent se gardent à part, entières (`en-attente.tombees.json`).
 */
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { isDeepStrictEqual } from 'node:util';
import * as v from 'valibot';
import type { SourceOperation } from '../../src/atelier/types';
import { insister } from '../lieu/ecriture.ts';

const Quart = v.picklist([0, 1, 2, 3]);
const Vu = v.object({ x: v.number(), y: v.number(), rotation: Quart });
const Rang = v.pipe(v.number(), v.integer(), v.minValue(0));
const Liste = v.picklist(['objects', 'furnished']);
const OperationSchema = v.variant('op', [
  v.object({
    op: v.literal('poser'),
    fichier: v.string(),
    liste: v.literal('objects'),
    objet: v.object({
      id: v.string(),
      type: v.string(),
      x: v.number(),
      y: v.number(),
      rotation: Quart,
      pourquoi: v.exactOptional(v.string()),
      on: v.exactOptional(v.union([v.string(), v.number()])),
      group: v.exactOptional(v.string()),
      quand: v.exactOptional(v.string()),
    }),
  }),
  v.object({
    op: v.literal('deplacer'),
    fichier: v.string(),
    liste: Liste,
    id: v.string(),
    index: Rang,
    x: v.number(),
    y: v.number(),
    rotation: Quart,
    avant: v.exactOptional(Vu),
    prop: v.exactOptional(v.string()),
    jumeaux: v.exactOptional(v.literal(true)),
    pourquoi: v.exactOptional(v.string()),
    quand: v.exactOptional(v.string()),
  }),
  v.object({
    op: v.literal('retirer'),
    fichier: v.string(),
    liste: Liste,
    id: v.string(),
    index: Rang,
    avant: v.exactOptional(Vu),
    prop: v.exactOptional(v.string()),
    jumeaux: v.exactOptional(v.literal(true)),
  }),
]);
const Branche = v.nullable(v.string());
/** Une opération et la branche où elle a été faite; `null`: pas notée (premières versions). */
const EnAttenteSchema = v.object({ branche: Branche, op: OperationSchema });
const surUneBranche = (
  branche: string | null,
  operations: readonly SourceOperation[],
): EnAttente[] => operations.map((op) => ({ branche, op }));
const FileSchema = v.union([
  v.pipe(
    // `branches`: celle de chaque opération, au même rang.
    v.object({
      schema: v.literal(2),
      branches: v.array(Branche),
      operations: v.array(OperationSchema),
    }),
    v.check((lu) => lu.branches.length === lu.operations.length, 'une branche par opération'),
    v.transform((lu): EnAttente[] =>
      lu.operations.map((op, i) => ({ branche: lu.branches[i] ?? null, op })),
    ),
  ),
  // Une seule branche pour toute la liste, puis la liste seule: les versions d'avant.
  v.pipe(
    v.object({
      schema: v.literal(1),
      branche: Branche,
      operations: v.array(OperationSchema),
    }),
    v.transform((lu): EnAttente[] => surUneBranche(lu.branche, lu.operations)),
  ),
  v.pipe(
    v.array(OperationSchema),
    v.transform((operations): EnAttente[] => surUneBranche(null, operations)),
  ),
]);

export interface EnAttente {
  readonly branche: string | null;
  readonly op: SourceOperation;
  /** Faite sur une autre branche, elle ne tient pas ici: gardée, pas montrée, retentée plus tard. */
  readonly dort?: true;
}

/** Les opérations reçues d'une page ouverte à la main, contrôlées comme celles du disque. */
export function lireOperations(recu: unknown): SourceOperation[] {
  const lu = v.safeParse(v.array(OperationSchema), recu);
  if (lu.success) return lu.output;
  const [issue] = lu.issues;
  throw new Error(`opérations illisibles: ${v.getDotPath(issue) ?? ''} ${issue.message}`);
}

/** Lesquelles de ces opérations la page montre encore: les siennes en sont une suite, dans l'ordre. */
export function encoreLa(
  file: readonly EnAttente[],
  page: readonly SourceOperation[],
): readonly boolean[] {
  let rang = 0;
  return file.map(({ op, dort }) => {
    if (dort === true || !isDeepStrictEqual(op, page[rang])) return false;
    rang += 1;
    return true;
  });
}

/**
 * La file après un geste dans la page: chaque opération garde sa branche, les neuves prennent celle
 * d'aujourd'hui, celles qui dorment restent à leur place.
 */
export function suivre(
  file: readonly EnAttente[],
  page: readonly SourceOperation[],
  ici: string,
): EnAttente[] {
  const la = encoreLa(file, page);
  const connues = la.filter(Boolean).length;
  return [
    ...file.filter(({ dort }, i) => dort === true || la[i] === true),
    ...surUneBranche(ici, page.slice(connues)),
  ];
}

/** Ce qu'il faut savoir avant d'enregistrer: des opérations viennent d'une autre branche. */
export function alerteDeBranche(file: readonly EnAttente[], ici: string): string | null {
  const autres = file.filter(({ branche, dort }) => dort !== true && branche !== ici);
  if (autres.length === 0) return null;
  const noms = [...new Set(autres.map(({ branche }) => branche))].map((branche) =>
    branche === null ? 'une branche qui n’a pas été notée' : `la branche ${branche}`,
  );
  return `ATTENTION, ${String(autres.length)} opération(s) en attente faites sur ${noms.join(' et ')}, tu es sur ${ici}: les enregistrer les écrirait ici`;
}

/** La branche de l'arbre de travail, ou le début du commit s'il n'y en a pas. */
export function brancheDe(paquet: string): string {
  const git = (...args: string[]): string => {
    const done = spawnSync('git', args, { cwd: paquet, encoding: 'utf8' });
    return done.status === 0 ? done.stdout.trim() : '';
  };
  return git('branch', '--show-current') || git('rev-parse', '--short', 'HEAD') || 'inconnue';
}

/** Cette branche existe encore dans l'arbre (le commit d'un arbre détaché n'en est pas une). */
export function brancheExiste(paquet: string, branche: string): boolean {
  const done = spawnSync('git', ['show-ref', '--verify', '--quiet', `refs/heads/${branche}`], {
    cwd: paquet,
  });
  // Sans réponse de git (pas installé, pas un dépôt), on ne déclare aucune branche perdue.
  return done.status !== 1;
}

const messageDe = (error: unknown): string =>
  error instanceof Error ? error.message : String(error);

/** `en-attente.json` donne `en-attente.<mot>.json`, à côté. */
const aCote = (file: string, mot: string): string => file.replace(/(\.json)?$/, `.${mot}.json`);

/**
 * Met un fichier de côté sous ce nom. Celui qui le portait prend un numéro: rien n'est écrasé, et le
 * dernier est toujours au même endroit.
 */
function mettreDeCote(file: string, cote: string): void {
  insister(() => {
    if (!existsSync(cote)) return;
    let rang = 1;
    while (existsSync(aCote(cote, String(rang)))) rang += 1;
    renameSync(cote, aCote(cote, String(rang)));
  });
  insister(() => {
    renameSync(file, cote);
  });
}

export interface Lecture<T> {
  readonly lu: T | null;
  /** Le contenu inattendu, mis de côté sous ce chemin. */
  readonly illisible: string | null;
  /** Le fichier est là et n'a pu être ni lu ni mis de côté: ne rien écrire par-dessus. */
  readonly refus: string | null;
}

/** Un fichier gardé d'une session à l'autre. Tenu un instant (Windows), il n'est pas illisible. */
export function lireGarde<T>(file: string, schema: v.GenericSchema<unknown, T>): Lecture<T> {
  const rien: Lecture<T> = { lu: null, illisible: null, refus: null };
  if (!existsSync(file)) return rien;
  let texte = '';
  try {
    insister(() => {
      texte = readFileSync(file, 'utf8');
    });
  } catch (error) {
    return { ...rien, refus: messageDe(error) };
  }
  try {
    const lu = v.safeParse(schema, JSON.parse(texte));
    if (lu.success) return { ...rien, lu: lu.output };
  } catch {
    // Texte coupé ou étranger: mis de côté comme le reste.
  }
  const cote = aCote(file, 'illisible');
  try {
    mettreDeCote(file, cote);
    return { ...rien, illisible: cote };
  } catch (error) {
    return {
      ...rien,
      refus: `contenu illisible, impossible à mettre de côté: ${messageDe(error)}`,
    };
  }
}

export const lireAttente = (file: string): Lecture<EnAttente[]> => lireGarde(file, FileSchema);

/**
 * Écrit un texte en entier ou pas du tout: à côté, puis renommé. Une écriture coupée (machine
 * éteinte, disque plein) laisse l'ancien fichier.
 */
export function ecrireEntier(file: string, texte: string): void {
  const essai = `${file}.${String(process.pid)}.essai`;
  mkdirSync(path.dirname(file), { recursive: true });
  try {
    writeFileSync(essai, texte);
    insister(() => {
      renameSync(essai, file);
    });
  } catch (error) {
    rmSync(essai, { force: true });
    throw error;
  }
}

const PagesSchema = v.object({
  schema: v.literal(1),
  pages: v.record(v.string(), v.object({ quand: v.string(), file: v.array(EnAttenteSchema) })),
});
/** Les opérations de chaque page ouverte à la main, par page, et quand elle les a envoyées. */
export type Pages = v.InferOutput<typeof PagesSchema>['pages'];
/** Leur fichier, à côté de celui de la session. */
export const fichierDesPages = (memoire: string): string => aCote(memoire, 'page');
export const lirePages = (file: string): Lecture<Pages> => {
  const { lu, ...reste } = lireGarde(file, PagesSchema);
  return { ...reste, lu: lu?.pages ?? null };
};
export function garderPages(file: string, pages: Pages): void {
  if (Object.keys(pages).length === 0)
    insister(() => {
      rmSync(file, { force: true });
    });
  else ecrireEntier(file, JSON.stringify({ schema: 1, pages }));
}

/** Une opération qui ne tient plus, sa branche, et pourquoi. */
export interface Tombee {
  readonly branche: string | null;
  readonly op: SourceOperation;
  readonly why: string;
}

/**
 * Garde à part, entières, des opérations qui tombent: leur place et leur « pourquoi » servent à les
 * refaire. S'ajoutent à celles d'avant. Rend où elles sont, ou pourquoi cela n'a pas pu se faire.
 */
export function garderTombees(
  file: string,
  tombees: readonly Tombee[],
): { readonly fichier: string } | { readonly echec: string } {
  const fichier = aCote(file, 'tombees');
  try {
    let avant: unknown[] = [];
    if (existsSync(fichier)) {
      let texte = '';
      insister(() => {
        texte = readFileSync(fichier, 'utf8');
      });
      try {
        const lu: unknown = JSON.parse(texte);
        if (!Array.isArray(lu)) throw new Error('liste attendue');
        avant = lu as unknown[];
      } catch {
        mettreDeCote(fichier, aCote(fichier, 'illisible'));
      }
    }
    const quand = new Date().toISOString();
    const ajout = tombees.map(({ branche, op, why }) => ({
      quand,
      branche,
      raison: why,
      operation: op,
    }));
    ecrireEntier(fichier, `${JSON.stringify([...avant, ...ajout], null, 2)}\n`);
    return { fichier };
  } catch (error) {
    return { echec: messageDe(error) };
  }
}

/** Garde ce qui attend; rend pourquoi cela n'a pas pu se faire, ou `null`. */
export function garderAttente(file: string, attente: readonly EnAttente[]): string | null {
  try {
    if (attente.length === 0)
      insister(() => {
        rmSync(file, { force: true });
      });
    else {
      const branches = attente.map(({ branche }) => branche);
      const operations = attente.map(({ op }) => op);
      ecrireEntier(file, JSON.stringify({ schema: 2, branches, operations }));
    }
    return null;
  } catch (error) {
    return messageDe(error);
  }
}

/** Des opérations en quelques mots: leur geste, leur meuble et leur endroit. */
export function nommer(operations: readonly SourceOperation[]): string {
  const noms = operations.map((op) => {
    const [, lieu, , fichier] = op.fichier.split('/');
    const ou = [lieu, fichier?.replace(/\.json$/, '')].filter((part) => part !== undefined);
    const id = op.op === 'poser' ? op.objet.id : op.id;
    return `${op.op} ${id}${ou.length === 0 ? '' : ` (${ou.join('/')})`}`;
  });
  return `${noms.slice(0, 8).join(', ')}${noms.length > 8 ? '...' : ''}`;
}
