/**
 * Les manifestes des modèles livrés et les cartes des lieux portent des notes pour le studio (pourquoi
 * un modèle existe ou un meuble est là, de quelle source il sort, son budget de triangles). Le jeu ne les lit pas: elles restent dans les
 * fichiers, où l'Atelier et les contrôles les lisent, et sont ôtées de la fabrication seulement
 * (ADR 0029). N'entre dans `NOTES` qu'un champ absent du schéma que lit le jeu;
 * `tests/notes-de-production.test.ts` vérifie qu'il voit le même manifeste avec et sans.
 */
import * as v from 'valibot';
import type { Plugin } from 'vite';
import { PlanSchema } from '../src/interface/carnet/plan.ts';

interface Notes {
  readonly file: RegExp;
  /** Table des modèles dans le manifeste, et champs ôtés de chacune de ses fiches. */
  readonly table: string;
  readonly fields: readonly string[];
}

export const NOTES: readonly Notes[] = [
  {
    // `trianglesParMateriau` reste: le jeu y reconnaît les modèles à braise (`burnsEmbers`).
    file: /\/assets\/commun\/decors\/decors\.json$/,
    table: 'models',
    fields: ['pourquoi', 'source', 'budget'],
  },
  {
    // `budget` reste: le schéma du jeu l'exige.
    file: /\/assets\/lieux\/[^/]+\/batiments\/batiments\.json$/,
    table: 'batiments',
    fields: ['trianglesParMateriau'],
  },
];

/** Carte et intérieurs d'un lieu: le « pourquoi » de chaque élément, à toute profondeur. */
const PLACE_MAP = /\/donnees\/lieux\/[^/]+\/(carte|interieurs\/[^/]+)\.json$/;

/**
 * Plan d'un lieu: le jeu n'en tire que la carte du carnet. On garde ce que lit son schéma, donc rien à
 * tenir à jour ici si le carnet lit un champ de plus.
 */
const PLACE_PLAN = /\/donnees\/lieux\/[^/]+\/plan\.json$/;

function withoutReasons(node: unknown): unknown {
  if (Array.isArray(node)) return node.map(withoutReasons);
  if (typeof node !== 'object' || node === null) return node;
  return Object.fromEntries(
    Object.entries(node)
      .filter(([field]) => field !== 'pourquoi')
      .map(([field, value]) => [field, withoutReasons(value)]),
  );
}

/** Le fichier sans ses notes, `null` si ce fichier n'en a pas à ôter. */
export function stripNotes(file: string, text: string): unknown {
  if (PLACE_PLAN.test(file)) return v.parse(PlanSchema, JSON.parse(text));
  if (PLACE_MAP.test(file)) return withoutReasons(JSON.parse(text));
  const notes = NOTES.find((entry) => entry.file.test(file));
  if (notes === undefined) return null;
  const manifest = JSON.parse(text) as Record<string, unknown>;
  const table = manifest[notes.table] as Record<string, Record<string, unknown>>;
  const kept = Object.entries(table).map(([id, sheet]) => [
    id,
    Object.fromEntries(Object.entries(sheet).filter(([field]) => !notes.fields.includes(field))),
  ]);
  return { ...manifest, [notes.table]: Object.fromEntries(kept) as unknown };
}

/** À la fabrication seulement: le serveur de développement et l'Atelier gardent tout. */
export function withoutProductionNotes(): Plugin {
  return {
    name: 'lpl-notes-de-production',
    apply: 'build',
    enforce: 'pre',
    transform(code, id) {
      const manifest = stripNotes(id, code);
      return manifest === null ? null : { code: JSON.stringify(manifest), map: null };
    },
  };
}
