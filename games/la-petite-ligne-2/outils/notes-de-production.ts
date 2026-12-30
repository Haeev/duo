/**
 * Les manifestes des modèles livrés et les cartes des lieux portent des notes pour le studio (pourquoi
 * un modèle existe ou un meuble est là, de quelle source il sort, son budget de triangles). Le jeu ne les lit pas: elles restent dans les
 * fichiers, où l'Atelier et les contrôles les lisent, et sont ôtées de la fabrication seulement
 * (ADR 0029). N'entre dans `NOTES` qu'un champ absent du schéma que lit le jeu, ou facultatif et que
 * seul le studio lit (`triangles`: le jeu compte la géométrie);
 * `tests/notes-de-production.test.ts` vérifie qu'il voit le même manifeste avec et sans.
 */
import * as v from 'valibot';
import type { Plugin } from 'vite';
import { PlanSchema } from '../src/interface/carnet/plan.ts';
import { emberSheet } from '../src/rendu/lieu/braises.ts';
import { stripShaderNotes } from './notes-de-nuanceur.ts';

interface Notes {
  readonly file: RegExp;
  /** Table des modèles dans le manifeste, et champs ôtés de chacune de ses fiches. */
  readonly table: string;
  readonly fields: readonly string[];
  /** Réduit les comptes par matériau à la braise. */
  readonly embers?: true;
}

export const NOTES: readonly Notes[] = [
  {
    // De `trianglesParMateriau`, seule la braise reste: le jeu y reconnaît les modèles qui éclairent.
    file: /\/assets\/commun\/decors\/decors\.json$/,
    table: 'models',
    fields: ['pourquoi', 'source', 'budget', 'triangles'],
    embers: true,
  },
  {
    // `budget` reste: le schéma du jeu l'exige.
    file: /\/assets\/lieux\/[^/]+\/batiments\/batiments\.json$/,
    table: 'batiments',
    fields: ['trianglesParMateriau'],
  },
  {
    // Ce que réunit chaque famille de pose, en une phrase: pour qui range une fiche (Atelier).
    file: /\/donnees-src\/pose\/familles\.json$/,
    table: 'familles',
    fields: ['dit'],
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

/** Règles du contrôle de cohérence: le jeu livré n'en garde que ces champs, ceux qu'il lit. */
const POSE_FILE = '/donnees-src/pose/regles.json';
export const POSE_RULES: readonly string[] = ['portes'];

/** Le fichier sans ses notes, `null` si ce fichier n'en a pas à ôter. */
export function stripNotes(file: string, text: string): unknown {
  if (PLACE_PLAN.test(file)) return v.parse(PlanSchema, JSON.parse(text));
  if (PLACE_MAP.test(file)) return withoutReasons(JSON.parse(text));
  if (file.endsWith(POSE_FILE))
    return Object.fromEntries(
      Object.entries(JSON.parse(text) as Record<string, unknown>).filter(([field]) =>
        POSE_RULES.includes(field),
      ),
    );
  const notes = NOTES.find((entry) => entry.file.test(file));
  if (notes === undefined) return null;
  const manifest = JSON.parse(text) as Record<string, unknown>;
  const table = manifest[notes.table] as Record<string, Record<string, unknown>>;
  const materials = manifest.materials as Parameters<typeof emberSheet>[1];
  const kept = Object.entries(table).map(([id, sheet]) => {
    const light = Object.fromEntries(
      Object.entries(sheet).filter(([field]) => !notes.fields.includes(field)),
    );
    return [id, notes.embers === true ? emberSheet(light, materials) : light];
  });
  return { ...manifest, [notes.table]: Object.fromEntries(kept) as unknown };
}

/** À la fabrication seulement: le serveur de développement et l'Atelier gardent tout. */
export function withoutProductionNotes(): Plugin[] {
  return [
    {
      name: 'lpl-notes-de-production',
      apply: 'build',
      enforce: 'pre',
      transform(code, id) {
        const manifest = stripNotes(id, code);
        return manifest === null ? null : { code: JSON.stringify(manifest), map: null };
      },
    },
    {
      // Après la traduction du TypeScript: l'analyse ne lit que du JavaScript.
      name: 'lpl-notes-de-nuanceur',
      apply: 'build',
      transform(code, id) {
        if (!/\/src\/.*\.ts$/.test(id)) return null;
        const light = stripShaderNotes(code);
        return light === null ? null : { code: light, map: null };
      },
    },
  ];
}
