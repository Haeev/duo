/**
 * Tables sonores chez le joueur: une faute ne coûte que ce qu'elle touche, et jamais le lancement.
 * L'entrée fautive (un son, une règle, un timbre) est écartée; une partie qui n'est pas une liste
 * d'entrées (les distances, les niveaux) reprend une valeur sûre. Le refus strict reste aux essais.
 */
import * as v from 'valibot';

export type FaultPath = readonly (string | number)[];
type Bag = Record<string | number, unknown>;
const isBag = (value: unknown): value is Bag => typeof value === 'object' && value !== null;

export interface Repair {
  /** Par partie de la table (`*`: toutes), longueur du chemin de ce qu'on écarte d'une faute. */
  readonly entries: Readonly<Record<string, number>>;
  /** La table entière, faite de valeurs sûres: chaque partie irréparable y reprend la sienne. */
  readonly safe: Readonly<Record<string, unknown>>;
}

/** Chaque tour répare au moins une faute; une table livrée n'en demande aucun. */
export const MAX_ROUNDS = 50;

/** Copie modifiable d'une table brute; illisible: vide, donc toute en valeurs sûres. */
export function repairable(raw: unknown): Bag {
  const copy: unknown = structuredClone(raw);
  return isBag(copy) && !Array.isArray(copy) ? copy : {};
}

/** Répare `data` sur place, pour les fautes de ces chemins. */
export function repair(data: Bag, paths: readonly FaultPath[], how: Repair): void {
  const entries = new Map<string, FaultPath>();
  for (const at of paths) {
    const root = String(at[0]);
    const depth = how.entries[root] ?? how.entries['*'];
    if (depth !== undefined && at.length >= depth) {
      const entry = at.slice(0, depth);
      entries.set(entry.join('.'), entry);
    } else if (root in how.safe) data[root] = structuredClone(how.safe[root]);
    else Reflect.deleteProperty(data, root);
  }
  // Dans une liste, du dernier au premier: les rangs qui restent à lire ne bougent pas.
  const ordered = [...entries.values()].sort((a, b) => Number(b.at(-1)) - Number(a.at(-1)) || 0);
  for (const entry of ordered) {
    let owner: unknown = data;
    for (const key of entry.slice(0, -1)) owner = isBag(owner) ? owner[key] : undefined;
    const last = entry.at(-1);
    if (last === undefined) continue;
    if (Array.isArray(owner)) owner.splice(Number(last), 1);
    else if (isBag(owner)) Reflect.deleteProperty(owner, last);
  }
}

export function issuePath(issue: v.BaseIssue<unknown>): FaultPath {
  return (issue.path ?? []).map(({ key }) => (typeof key === 'number' ? key : String(key)));
}

/** Une faute de forme, dite comme dans les essais: fichier, chemin, raison. */
export function issueText(file: string, issue: v.BaseIssue<unknown>): string {
  const at = issuePath(issue);
  return `${file}: ${at.length === 0 ? '(racine)' : at.join('.')}: ${issue.message}`;
}

/** Lit une table en réparant ses fautes de forme; `problems`: ce qui a été dit fautif. */
export function readRepaired<T extends v.GenericSchema>(
  schema: T,
  file: string,
  raw: unknown,
  how: Repair,
): { readonly table: v.InferOutput<T>; readonly problems: readonly string[] } {
  const problems = new Set<string>();
  const data = repairable(raw);
  if (data !== raw && !isBag(raw)) problems.add(`${file}: (racine): table illisible`);
  for (let round = 0; round < MAX_ROUNDS; round++) {
    const read = v.safeParse(schema, data);
    if (read.success) return { table: read.output, problems: [...problems] };
    for (const issue of read.issues) problems.add(issueText(file, issue));
    repair(data, read.issues.map(issuePath), how);
  }
  return { table: v.parse(schema, how.safe), problems: [...problems] };
}
