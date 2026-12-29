/**
 * Les opérations en attente d'une session de l'Atelier, gardées pour la suivante
 * (`.atelier/en-attente.json`), avec la branche où elles ont été faites. Le fichier vient peut-être
 * d'une autre version de l'outil: ce qui ne se comprend pas est mis de côté, jamais cru ni écrasé.
 * Celles qui tombent se gardent à part, entières (`en-attente.tombees.json`).
 */
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';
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
const AttenteSchema = v.union([
  v.object({
    schema: v.literal(1),
    branche: v.nullable(v.string()),
    operations: v.array(OperationSchema),
  }),
  // Première version de l'outil: la liste seule, sans sa branche.
  v.pipe(
    v.array(OperationSchema),
    v.transform((operations) => ({ schema: 1 as const, branche: null, operations })),
  ),
]);

export interface Attente {
  /** Celle où elles ont été faites, `null`: pas notée (première version de l'outil). */
  readonly branche: string | null;
  readonly operations: readonly SourceOperation[];
}

/** La branche de l'arbre de travail, ou le début du commit s'il n'y en a pas. */
export function brancheDe(paquet: string): string {
  const git = (...args: string[]): string => {
    const done = spawnSync('git', args, { cwd: paquet, encoding: 'utf8' });
    return done.status === 0 ? done.stdout.trim() : '';
  };
  return git('branch', '--show-current') || git('rev-parse', '--short', 'HEAD') || 'inconnue';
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

export interface Lecture {
  readonly attente: Attente | null;
  /** Le contenu inattendu, mis de côté sous ce chemin. */
  readonly illisible: string | null;
  /** Le fichier est là et n'a pu être ni lu ni mis de côté: ne rien écrire par-dessus. */
  readonly refus: string | null;
}

/** Ce qui attendait. Un fichier tenu un instant (Windows) n'est pas un contenu illisible. */
export function lireAttente(file: string): Lecture {
  const rien: Lecture = { attente: null, illisible: null, refus: null };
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
    const lu = v.safeParse(AttenteSchema, JSON.parse(texte));
    if (lu.success) return { ...rien, attente: lu.output };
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

/** Une opération qui ne tient plus, et pourquoi. */
export interface Tombee {
  readonly op: SourceOperation;
  readonly why: string;
}

/**
 * Garde à part, entières, des opérations qui tombent: leur place et leur « pourquoi » servent à les
 * refaire. S'ajoutent à celles d'avant. Rend où elles sont, ou pourquoi cela n'a pas pu se faire.
 */
export function garderTombees(
  file: string,
  branche: string | null,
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
    const ajout = tombees.map(({ op, why }) => ({ quand, branche, raison: why, operation: op }));
    insister(() => {
      mkdirSync(path.dirname(fichier), { recursive: true });
      writeFileSync(fichier, `${JSON.stringify([...avant, ...ajout], null, 2)}\n`);
    });
    return { fichier };
  } catch (error) {
    return { echec: messageDe(error) };
  }
}

/** Garde ce qui attend; rend pourquoi cela n'a pas pu se faire, ou `null`. */
export function garderAttente(file: string, { branche, operations }: Attente): string | null {
  try {
    insister(() => {
      if (operations.length === 0) rmSync(file, { force: true });
      else {
        mkdirSync(path.dirname(file), { recursive: true });
        writeFileSync(file, JSON.stringify({ schema: 1, branche, operations }));
      }
    });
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
