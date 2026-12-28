/**
 * Retouche d'un texte JSON: seules les valeurs qui ont changé entre `avant` et `apres` sont
 * réécrites; le reste (retraits, ordre des clés, listes sur une ligne) reste à l'octet. Sert à
 * l'Atelier pour un fichier du plan qui n'a pas la mise en forme de `outils/lieu/format.ts`.
 */
import { isDeepStrictEqual } from 'node:util';
import { enLigne } from '../lieu/format.ts';

interface Member {
  /** Clé d'un objet, `null` dans une liste. */
  readonly key: string | null;
  /** Début du membre (sa clé, ou sa valeur dans une liste). */
  readonly start: number;
  readonly value: Node;
}
interface Node {
  readonly start: number;
  readonly end: number;
  /** `[` ou `{`, `null`: une valeur simple. */
  readonly open: '[' | '{' | null;
  readonly members: readonly Member[];
}

/** Arbre des positions d'un JSON valide (déjà vérifié par `JSON.parse`). */
function parse(text: string): Node {
  let at = 0;
  const blank = (): void => {
    while (' \t\r\n'.includes(text[at] ?? '.')) at += 1;
  };
  const string = (): string => {
    const start = at;
    at += 1;
    while (text[at] !== '"') at += text[at] === '\\' ? 2 : 1;
    at += 1;
    return JSON.parse(text.slice(start, at)) as string;
  };
  const value = (): Node => {
    blank();
    const start = at;
    const open = text[at];
    if (open !== '[' && open !== '{') {
      if (open === '"') string();
      else while (!',]} \t\r\n'.includes(text[at] ?? ',')) at += 1;
      return { start, end: at, open: null, members: [] };
    }
    const close = open === '[' ? ']' : '}';
    const members: Member[] = [];
    at += 1;
    blank();
    while (text[at] !== close) {
      const from = at;
      let key: string | null = null;
      if (open === '{') {
        key = string();
        blank();
        at += 1; // les deux-points
      }
      const child = value();
      members.push({ key, start: from, value: child });
      blank();
      if (text[at] === ',') at += 1;
      blank();
    }
    at += 1;
    return { start, end: at, open, members };
  };
  return value();
}

/** Le retrait de la ligne où commence `at`. */
function indentAt(text: string, at: number): string {
  const line = text.lastIndexOf('\n', at) + 1;
  return /^[ \t]*/.exec(text.slice(line))?.[0] ?? '';
}

/** Une valeur neuve, écrite comme son modèle: étalée s'il l'est, sur une ligne sinon. */
function render(text: string, value: unknown, model: Node | undefined, indent: string): string {
  const spread = model !== undefined && text.slice(model.start, model.end).includes('\n');
  if (!spread || typeof value !== 'object' || value === null) return enLigne(value);
  const unit = /\n([ \t]+)/.exec(text)?.[1] ?? '  ';
  const array = Array.isArray(value);
  const entries = Object.entries(value);
  if (entries.length === 0) return array ? '[]' : '{}';
  const inner = indent + unit;
  const lines = entries.map(([key, item]) => {
    const twin = model.members.find((m) => m.key === (array ? null : key))?.value;
    const body = render(text, item, twin, inner);
    return `${inner}${array ? '' : `${JSON.stringify(key)}: `}${body}`;
  });
  return `${array ? '[' : '{'}\n${lines.join(',\n')}\n${indent}${array ? ']' : '}'}`;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

const idOf = (value: unknown): unknown =>
  isRecord(value) && typeof value.id === 'string' ? value.id : value;

/** Le nouveau texte du nœud, qui valait `avant` et vaut désormais `apres`. */
function patch(text: string, node: Node, avant: unknown, apres: unknown): string {
  const source = text.slice(node.start, node.end);
  if (isDeepStrictEqual(avant, apres)) return source;
  const list = node.open === '[' && Array.isArray(avant) && Array.isArray(apres);
  const table = node.open === '{' && isRecord(avant) && isRecord(apres);
  const first = node.members[0];
  if (!(list || table) || first === undefined)
    return render(text, apres, node, indentAt(text, node.start));

  // Chaque membre garde les blancs qui le précèdent; un neuf prend ceux de son voisin.
  const gaps = node.members.map((m) => /\s*$/.exec(text.slice(node.start, m.start))?.[0] ?? '');
  const last = node.members[node.members.length - 1] ?? first;
  const tail = text.slice(last.value.end, node.end);
  const out: string[] = [];
  let gap = gaps[0] ?? '';
  const push = (index: number, body: string): void => {
    const kept = index < 0 ? gap : (gaps[index] ?? gap);
    const spacing = out.length > 0 && kept === '' ? (gaps[1] ?? ' ') : kept;
    out.push(`${spacing}${body}`);
    gap = spacing;
  };
  const keep = (member: Member, index: number, was: unknown, is: unknown): void => {
    const prefix = text.slice(member.start, member.value.start);
    push(index, `${prefix}${patch(text, member.value, was, is)}`);
  };
  if (list) {
    const before: unknown[] = avant;
    for (const item of apres as unknown[]) {
      const index = before.findIndex((other) => isDeepStrictEqual(idOf(other), idOf(item)));
      const member = node.members[index];
      if (member !== undefined) keep(member, index, before[index], item);
      else
        push(
          -1,
          render(
            text,
            item,
            first.value,
            gap.slice(gap.lastIndexOf('\n') + 1) || indentAt(text, first.start),
          ),
        );
    }
  } else {
    const was = avant as Record<string, unknown>;
    const is = apres as Record<string, unknown>;
    node.members.forEach((member, index) => {
      const key = member.key ?? '';
      // Une clé absente de `avant` (inconnue du schéma) reste telle quelle.
      if (!(key in was)) push(index, text.slice(member.start, member.value.end));
      else if (key in is) keep(member, index, was[key], is[key]);
    });
    for (const [key, item] of Object.entries(is))
      if (!node.members.some((m) => m.key === key) && !isDeepStrictEqual(was[key], item))
        push(
          -1,
          `${JSON.stringify(key)}: ${render(text, item, undefined, indentAt(text, first.start))}`,
        );
  }
  const close = node.open === '[' ? ']' : '}';
  if (out.length === 0) return `${node.open}${close}`;
  return `${node.open}${out.join(',')}${tail}`;
}

/** Le texte retouché: `texte` à la mise en forme près, avec ce qui a changé de `avant` à `apres`. */
export function retoucher(texte: string, avant: unknown, apres: unknown): string {
  JSON.parse(texte);
  const root = parse(texte);
  return `${texte.slice(0, root.start)}${patch(texte, root, avant, apres)}${texte.slice(root.end)}`;
}
