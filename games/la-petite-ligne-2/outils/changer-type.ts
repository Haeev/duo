/**
 * Change la fiche d'un meuble déjà posé dans la source du plan d'un lieu, place, sens et « pourquoi »
 * gardés. L'Atelier ne sait pas encore le faire (docs/production/atelier.md, « Besoins d'outil »).
 *
 * Lancer: node outils/changer-type.ts <lieu> <id>=<type> [<id>=<type>...] [--ecrire]
 * Sans `--ecrire`, rien n'est écrit. Seule la valeur de `type` change, que le meuble tienne sur une
 * ligne ou sur plusieurs (certains intérieurs). Prévient quand le changement ne suffirait pas: une
 * ligne que `dessiner_plan.py` réécrit, un type dont une devanture dépend.
 */
import { existsSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';

const ROOT = path.join(import.meta.dirname, '..');
const args = process.argv.slice(2);
const write = args.includes('--ecrire');
const [place, ...changes] = args.filter((a) => a !== '--ecrire');

function fail(message: string): never {
  process.stderr.write(`${message}\n`);
  process.exit(1);
}

/** Emprise d'une fiche de meuble, en texte comparable. */
function sizeOf(type: string): string {
  const file = path.join(ROOT, 'donnees', 'commun', 'meubles', `${type}.json`);
  if (!existsSync(file)) fail(`fiche inconnue: ${type}`);
  const def: unknown = JSON.parse(readFileSync(file, 'utf8'));
  return JSON.stringify(typeof def === 'object' && def !== null && 'size' in def ? def.size : null);
}

if (place === undefined || changes.length === 0)
  fail('usage: node outils/changer-type.ts <lieu> <id>=<type> [...] [--ecrire]');
const plan = path.join(ROOT, 'donnees-src', 'lieux', place, 'plan');
if (!existsSync(plan)) fail(`lieu sans plan: ${place}`);
const texts = new Map(
  readdirSync(plan, { recursive: true, encoding: 'utf8' })
    .filter((f) => f.endsWith('.json'))
    .map((f) => [f, readFileSync(path.join(plan, f), 'utf8')] as const),
);
/** Types qu'une devanture prend pour indice de son commerce (`indices`): les retirer change la rue. */
const shops = path.join(ROOT, 'src', 'rendu', 'lieu', 'devantures');
const clues = new Set(
  (existsSync(shops) ? readdirSync(shops) : []).flatMap((name) => {
    const { indices = [] } = JSON.parse(readFileSync(path.join(shops, name), 'utf8')) as {
      indices?: string[];
    };
    return indices.flatMap((clue) => clue.split('+'));
  }),
);
const touched = new Set<string>();
for (const change of changes) {
  const [id = '', type = ''] = change.split('=');
  if (!/^[\w-]+$/.test(id) || !/^[\w-]+$/.test(type)) fail(`attendu <id>=<type>: ${change}`);
  const line = new RegExp(`("id":\\s*"${id}",\\s*"type":\\s*")([\\w-]+)(")`, 'g');
  const found = [...texts].flatMap(([file, text]) =>
    [...text.matchAll(line)].map((m) => ({ file, text, from: m[2] ?? '' })),
  );
  const [hit] = found;
  if (hit === undefined || found.length > 1)
    fail(`${id}: ${String(found.length)} meuble(s) de ce nom`);
  if (sizeOf(hit.from) !== sizeOf(type))
    fail(`${id}: ${hit.from} et ${type}, emprises différentes`);
  texts.set(hit.file, hit.text.replace(line, `$1${type}$3`));
  touched.add(hit.file);
  process.stdout.write(`${hit.file}: ${id}: ${hit.from} -> ${type}\n`);
  if (id.startsWith('ville-'))
    process.stdout.write(
      `  attention, ${id} sort de dessiner_plan.py, qui l'effacera: changer aussi son type là-bas\n`,
    );
  if (clues.has(hit.from))
    process.stdout.write(
      `  attention, « ${hit.from} » annonce une vitrine: déclarer le commerce sur l'immeuble (tests/vitrines-hautefonte.test.ts)\n`,
    );
}
if (write) for (const file of touched) writeFileSync(path.join(plan, file), texts.get(file) ?? '');
process.stdout.write(write ? 'écrit; relancer pnpm lieu\n' : 'rien écrit (--ecrire pour écrire)\n');
