/**
 * Le garde-fou de poids du code fabriqué (plafonds: `vite.config.ts`, ADR 0029). Il pèse les
 * fichiers ÉCRITS: Vite complète encore les lots après `generateBundle` (adresses des lots tardifs),
 * et les peser là en compterait moins que ce que lit la machine du joueur.
 *
 * Le refus tombe donc APRÈS l'écriture. Pour que ce `dist/` ne se publie pas, sa page d'entrée
 * change de nom (`index.refuse.html`): sans `index.html`, l'emballage de Duo le refuse, et le jeu ne
 * s'ouvre pas. La fabrication suivante vide le dossier et la remet.
 */
import { existsSync, renameSync } from 'node:fs';
import path from 'node:path';
import type { Plugin } from 'vite';

const ENTRY = 'index.html';
const REFUSED_ENTRY = 'index.refuse.html';

export interface CodeBudgets {
  /** Plafond de chaque lot nommé (octets). */
  readonly chunks: Readonly<Record<string, number>>;
  /** Celui de tout autre lot. */
  readonly other: number;
  /** Celui du démarrage: le lot principal et tout ce qu'il importe d'office. */
  readonly startup: number;
  /** Lots demandés à part que le jeu attend pourtant avant sa première image: dits, sans plafond. */
  readonly awaited?: readonly string[];
}

/** Un son, une image ou un modèle recopié en texte: un tiers plus lourd, et lu dès le démarrage. */
const EMBEDDED_MEDIA = /data:([\w/.+-]+);base64,[A-Za-z0-9+/=]{64}/;

interface Chunk {
  readonly fileName: string;
  readonly code: string;
  readonly isEntry: boolean;
  readonly imports: readonly string[];
  /** Posé par Vite: les feuilles de style qui se chargent avec le lot. */
  readonly viteMetadata?: { readonly importedCss: ReadonlySet<string> };
}

/** Ces lots et tout ce qu'ils importent d'office, de proche en proche. */
function withImports(chunks: readonly Chunk[], from: readonly Chunk[]): Set<Chunk> {
  const byFile = new Map(chunks.map((chunk) => [chunk.fileName, chunk]));
  const startup = new Set(from);
  for (const chunk of startup)
    for (const file of chunk.imports) {
      const imported = byFile.get(file);
      if (imported !== undefined) startup.add(imported);
    }
  return startup;
}

const weigh = (texts: Iterable<string | Uint8Array>): number =>
  [...texts].reduce((sum, text) => sum + Buffer.byteLength(text), 0);

export function codeBudget(budgets: CodeBudgets): Plugin {
  return {
    name: 'lpl-budget-code',
    apply: 'build',
    generateBundle(_options, bundle) {
      for (const output of Object.values(bundle)) {
        const text = output.type === 'chunk' ? output.code : output.source;
        if (output.type === 'asset' && !output.fileName.endsWith('.css')) continue;
        const media = EMBEDDED_MEDIA.exec(typeof text === 'string' ? text : text.toString());
        if (media !== null)
          this.error(`« ${output.fileName} »: média ${media[1] ?? ''} recopié en base64.`);
      }
    },
    writeBundle({ dir }, bundle) {
      const refuse = (reason: string): never => {
        const entry = path.join(dir ?? '', ENTRY);
        if (dir !== undefined && existsSync(entry))
          renameSync(entry, path.join(dir, REFUSED_ENTRY));
        return this.error(
          `${reason} Ce dist/ ne se publie pas: ${ENTRY} devient ${REFUSED_ENTRY}.`,
        );
      };
      const chunks = Object.values(bundle).filter((output) => output.type === 'chunk');
      const startup = withImports(
        chunks,
        chunks.filter((chunk) => chunk.isEntry),
      );
      const total = weigh([...startup].map(({ code }) => code));
      // Dit à chaque fabrication, refusée ou non: le chiffre se suit d'une fournée à l'autre.
      this.info(
        `démarrage: ${String(total)} octets écrits en ${String(startup.size)} lots, marge ${String(budgets.startup - total)} sur ${String(budgets.startup)}`,
      );
      // Deux chiffres à suivre, sans plafond: ils ne refusent rien.
      const awaited = budgets.awaited ?? [];
      const lost = awaited.filter((name) => !chunks.some((chunk) => chunk.name === name));
      const first = withImports(chunks, [
        ...startup,
        ...chunks.filter((chunk) => awaited.includes(chunk.name)),
      ]);
      this.info(
        `avant la première image: ${String(weigh([...first].map(({ code }) => code)))} octets écrits en ${String(first.size)} lots, sans plafond${
          lost.length === 0
            ? ''
            : ` (INCOMPLET, lot attendu introuvable: ${lost.join(', ')}, voir vite.config.ts)`
        }`,
      );
      const styles = new Map(
        Object.values(bundle).flatMap((output) =>
          output.type === 'asset' && output.fileName.endsWith('.css')
            ? [[output.fileName, output.source] as const]
            : [],
        ),
      );
      const early = new Set(
        [...first].flatMap((chunk) => [...(chunk.viteMetadata?.importedCss ?? [])]),
      );
      this.info(
        `feuilles de style: ${String(weigh([...styles].filter(([file]) => early.has(file)).map(([, text]) => text)))} octets avant la première image, ${String(weigh(styles.values()))} en tout (${String(styles.size)} fichiers), sans plafond`,
      );
      for (const output of chunks) {
        const size = Buffer.byteLength(output.code);
        const budget = budgets.chunks[output.name] ?? budgets.other;
        if (size > budget)
          refuse(
            `Lot « ${output.name} »: ${String(size)} octets, budget ${String(budget)} (vite.config.ts).`,
          );
      }
      if (total > budgets.startup)
        refuse(
          `Démarrage: ${String(total)} octets en ${String(startup.size)} lots, budget ${String(budgets.startup)} (vite.config.ts).`,
        );
    },
  };
}
