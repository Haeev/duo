/**
 * Lecture champ par champ d'un réglage gardé: un champ absent, abîmé ou inconnu ne coûte que
 * lui-même, les autres restent (une version passée ou future du jeu a pu l'écrire).
 */
import * as v from 'valibot';

export type FieldSchemas<T> = { readonly [K in keyof T]: v.GenericSchema<unknown, T[K]> };

function valid<V>(schema: v.GenericSchema<unknown, V>, raw: unknown, fallback: V): V {
  const read = v.safeParse(schema, raw);
  return read.success ? read.output : fallback;
}

export function keepValidFields<T extends object>(
  schemas: FieldSchemas<T>,
  raw: unknown,
  fallback: T,
): T {
  if (typeof raw !== 'object' || raw === null) return fallback;
  const fields = raw as Readonly<Record<string, unknown>>;
  const out = { ...fallback };
  for (const key of Object.keys(schemas) as (keyof T & string)[])
    out[key] = valid<T[typeof key]>(schemas[key], fields[key], fallback[key]);
  return out;
}

/** Ce que `patch` change vraiment par rapport à `current`. */
export function changedFields<T extends object>(current: T, patch: Partial<T>): Partial<T> {
  const out: Partial<T> = {};
  for (const key of Object.keys(patch) as (keyof T)[])
    if (patch[key] !== current[key]) out[key] = patch[key];
  return out;
}

/**
 * Garde ces champs sous `key`, par-dessus ceux qui y sont déjà. On ne garde que ce que le joueur a
 * changé: le reste suit les valeurs d'origine, même quand une version suivante les rééquilibre.
 */
export function keepFields(
  storage: Pick<Storage, 'getItem' | 'setItem'> | null,
  key: string,
  fields: object,
): void {
  if (storage === null || Object.keys(fields).length === 0) return;
  let kept: unknown = null;
  try {
    kept = JSON.parse(storage.getItem(key) ?? 'null');
  } catch {
    // Texte abîmé: il est remplacé.
  }
  try {
    const before = typeof kept === 'object' && !Array.isArray(kept) ? kept : null;
    storage.setItem(key, JSON.stringify({ ...before, ...fields }));
  } catch {
    // Stockage plein ou refusé: le réglage vaut pour la séance.
  }
}
