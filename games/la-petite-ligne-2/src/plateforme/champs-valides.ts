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
