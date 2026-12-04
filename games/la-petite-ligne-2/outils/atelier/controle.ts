/**
 * Le point d'appel du contrôle de cohérence (outil C1) pour l'Atelier: `comparer` et `enregistrer`
 * le lancent sur chaque intérieur (ou le dehors) que les opérations en attente touchent, avec le
 * plan tel qu'il serait après elles. Ses erreurs bloquent l'enregistrement (sauf `--malgre`), ses
 * alertes s'affichent seulement.
 *
 * Une erreur déjà présente avant les opérations ne bloque pas: seul ce que l'on vient de casser
 * arrête l'enregistrement (`ancien` sur le diagnostic, voir `enregistrement.ts`).
 *
 * Le contrôle est cherché dans cet ordre:
 *   1. le module nommé par `ATELIER_CONTROLE` (chemin d'un fichier .ts, relatif au paquet): essais;
 *   2. `outils/atelier/controle-coherence.ts`, l'adaptateur du contrôle de cohérence du plan
 *      (`outils/lieu/coherence.ts`), qui exporte `controleAtelier` (forme ci-dessous).
 * Un module absent ou sans cet export: tout passe.
 */
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import type { Interieur, MeubleDehors, PlanSource } from '../lieu/schema.ts';

/** Ce que l'on contrôle: un intérieur entier, ou le mobilier du dehors (meubles touchés nommés). */
export type CibleControle =
  | { readonly genre: 'interieur'; readonly id: string; readonly interieur: Interieur }
  | {
      readonly genre: 'dehors';
      readonly meubles: readonly MeubleDehors[];
      /** Les meubles touchés par les opérations: le contrôle peut se borner à leurs zones. */
      readonly touches: readonly string[];
    };

/** Les fiches de meubles du jeu (`donnees/commun/meubles/<type>.json`), telles quelles. */
export type FichesMeubles = ReadonlyMap<string, Readonly<Record<string, unknown>>>;

export interface DiagnosticControle {
  readonly niveau: 'erreur' | 'alerte';
  readonly message: string;
  /** Le meuble en cause, s'il y en a un. */
  readonly meuble?: string;
  /** Le même diagnostic existait avant les opérations: il s'affiche mais ne bloque pas. */
  readonly ancien?: boolean;
}

/** Ce dont un contrôle a besoin au-delà de sa cible: le lieu entier, dans l'état contrôlé. */
export interface ContexteControle {
  readonly paquet: string;
  readonly lieu: string;
  readonly plan: PlanSource;
  /** Logements modifiés par les opérations (chemin relatif au paquet) et leur contenu contrôlé. */
  readonly logements: ReadonlyMap<string, Readonly<Record<string, unknown>>>;
}

/** La forme attendue: synchrone, sans écrire. */
export type ControleCoherence = (
  cible: CibleControle,
  fiches: FichesMeubles,
  contexte: ContexteControle,
) => readonly DiagnosticControle[];

const EXPORT = 'controleAtelier';

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/** Le contrôle s'il existe, `null` sinon. Une faute de chargement est une vraie erreur: elle remonte. */
export async function chargerControle(paquet: string): Promise<ControleCoherence | null> {
  const asked = process.env.ATELIER_CONTROLE;
  const file =
    asked !== undefined && asked !== ''
      ? path.resolve(paquet, asked)
      : path.join(paquet, 'outils', 'atelier', 'controle-coherence.ts');
  if (!existsSync(file)) {
    if (asked !== undefined && asked !== '')
      throw new Error(`ATELIER_CONTROLE: fichier introuvable: ${file}`);
    return null;
  }
  const module: unknown = await import(pathToFileURL(file).href);
  const found = isRecord(module) ? module[EXPORT] : undefined;
  if (typeof found !== 'function') return null;
  // Forme vérifiée à l'appel (`lancerControle`): un module tiers ne garantit rien aux types.
  return found as ControleCoherence;
}

export function chargerFiches(paquet: string): FichesMeubles {
  const dossier = path.join(paquet, 'donnees', 'commun', 'meubles');
  const fiches = new Map<string, Readonly<Record<string, unknown>>>();
  for (const name of readdirSync(dossier)
    .filter((n) => n.endsWith('.json'))
    .sort()) {
    const data: unknown = JSON.parse(readFileSync(path.join(dossier, name), 'utf8'));
    if (isRecord(data)) fiches.set(name.slice(0, -'.json'.length), data);
  }
  return fiches;
}

/** Lance le contrôle sur chaque cible et rend ses diagnostics, contrôlés à l'exécution. */
export function lancerControle(
  controle: ControleCoherence,
  cibles: readonly CibleControle[],
  fiches: FichesMeubles,
  contexte: ContexteControle,
): DiagnosticControle[] {
  const out: DiagnosticControle[] = [];
  for (const cible of cibles) {
    const rendu: unknown = controle(cible, fiches, contexte);
    if (!Array.isArray(rendu)) throw new Error(`${EXPORT}: une liste de diagnostics est attendue`);
    const ou = cible.genre === 'interieur' ? cible.id : 'dehors';
    for (const item of rendu as unknown[]) {
      if (!isRecord(item) || (item.niveau !== 'erreur' && item.niveau !== 'alerte'))
        throw new Error(`${EXPORT}: diagnostic illisible (${JSON.stringify(item)})`);
      const message = typeof item.message === 'string' ? item.message : String(item.message);
      out.push({
        niveau: item.niveau,
        message: `${ou}: ${message}`,
        ...(typeof item.meuble === 'string' ? { meuble: item.meuble } : {}),
      });
    }
  }
  return out;
}
