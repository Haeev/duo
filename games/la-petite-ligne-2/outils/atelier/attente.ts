/**
 * Les opérations en attente d'une session de l'Atelier, gardées pour la suivante
 * (`.atelier/en-attente.json`), avec la branche où elles ont été faites. Le fichier vient peut-être
 * d'une autre version de l'outil: ce qui ne se lit pas est mis de côté, jamais cru.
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
const AttenteSchema = v.object({
  schema: v.literal(1),
  branche: v.string(),
  operations: v.array(OperationSchema),
});

export interface Attente {
  readonly branche: string;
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

/** Ce qui attendait; `illisible`: le contenu inattendu, mis de côté sous ce chemin. */
export function lireAttente(file: string): {
  readonly attente: Attente | null;
  readonly illisible: string | null;
} {
  if (!existsSync(file)) return { attente: null, illisible: null };
  try {
    const lu = v.safeParse(AttenteSchema, JSON.parse(readFileSync(file, 'utf8')));
    if (lu.success) return { attente: lu.output, illisible: null };
  } catch {
    // Texte coupé ou étranger: mis de côté comme le reste.
  }
  const cote = path.join(path.dirname(file), 'en-attente.illisible.json');
  try {
    renameSync(file, cote);
    return { attente: null, illisible: cote };
  } catch {
    return { attente: null, illisible: file };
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
    return error instanceof Error ? error.message : String(error);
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
