/**
 * L'Atelier: essai de bout en bout du pilote (`pnpm atelier:essai`, une quinzaine de secondes avec
 * le démarrage de Chromium). Il lance sa propre session (dossier `.atelier/essai`, pour ne pas
 * toucher à celle d'un membre au travail), demande la planche de `maison-rdc` et sa liste
 * d'objets, applique un déplacement en mémoire, vérifie que la liste a changé et que l'image
 * aussi, contrôle les codes de sortie, puis ferme la session. Sort en code 1 au premier écart.
 *
 * Lancé par Node tel quel (types effacés): aucun import d'un autre fichier TypeScript.
 */
import { spawnSync } from 'node:child_process';
import { readFileSync, rmSync, statSync } from 'node:fs';
import path from 'node:path';

const HERE = import.meta.dirname;
const PACKAGE = path.resolve(HERE, '..', '..');
const STATE = path.join(PACKAGE, '.atelier', 'essai');
const ROOM = 'maison-rdc';

interface Run {
  readonly code: number;
  readonly out: string;
  readonly err: string;
  readonly ms: number;
}

function atelier(...args: string[]): Run {
  const started = Date.now();
  const done = spawnSync(process.execPath, [path.join(HERE, 'pilote.ts'), ...args], {
    cwd: PACKAGE,
    encoding: 'utf8',
    env: { ...process.env, ATELIER_DOSSIER: STATE, INIT_CWD: PACKAGE },
    timeout: 240_000,
  });
  return {
    code: done.status ?? -1,
    out: done.stdout.trim(),
    err: done.stderr.trim(),
    ms: Date.now() - started,
  };
}

const failures: string[] = [];
const notes: string[] = [];

function check(what: string, ok: boolean, detail = ''): void {
  if (ok) notes.push(`ok    ${what}`);
  else failures.push(`ÉCHEC ${what}${detail === '' ? '' : `: ${detail}`}`);
}

function json(run: Run): Record<string, unknown> {
  try {
    const data: unknown = JSON.parse(run.out);
    return typeof data === 'object' && data !== null ? (data as Record<string, unknown>) : {};
  } catch {
    return {};
  }
}

/** Chemin de l'image d'une réponse, ou chaîne vide. */
function imageOf(run: Run): string {
  const image = json(run).image;
  return typeof image === 'string' ? image : '';
}

/** Largeur et hauteur d'un PNG, lues dans son en-tête. */
function pngSize(file: string): { width: number; height: number } {
  const head = readFileSync(file).subarray(0, 24);
  return { width: head.readUInt32BE(16), height: head.readUInt32BE(20) };
}

/** Première ligne d'objet de la liste qui est un meuble de la pièce, modifiable (pas « déduit »). */
function firstObject(list: string): { id: string; x: number; y: number } | null {
  for (const line of list.split('\n')) {
    const [id, , where, , , , flags] = line.split('\t');
    if (id === undefined || where === undefined || line.startsWith('#')) continue;
    if ((flags ?? '').includes('déduit') || (flags ?? '').includes('absent')) continue;
    const [x, y] = where.split(',').map(Number);
    if (x !== undefined && y !== undefined && Number.isFinite(x) && Number.isFinite(y))
      return { id, x, y };
  }
  return null;
}

function main(): number {
  rmSync(STATE, { recursive: true, force: true });
  try {
    const sheet = atelier('planche', ROOM);
    const sheetData = json(sheet);
    const image = typeof sheetData.image === 'string' ? sheetData.image : '';
    check('la planche répond (session lancée au besoin)', sheet.code === 0, sheet.err);
    check('la planche rend un chemin d’image absolu', path.isAbsolute(image), image);
    if (path.isAbsolute(image)) {
      const size = pngSize(image);
      check(
        'la planche fait 1560 x 1040 points et pèse plus de 100 ko',
        size.width === 1560 && size.height === 1040 && statSync(image).size > 100_000,
        `${String(size.width)}x${String(size.height)}, ${String(statSync(image).size)} octets`,
      );
    }
    const diagnostic = sheetData.diagnostic as { calage?: number; interieur?: string } | undefined;
    check('le diagnostic nomme la pièce', diagnostic?.interieur === ROOM);
    check(
      'les calques sont calés sur le rendu',
      diagnostic?.calage === 0,
      String(diagnostic?.calage),
    );

    const before = atelier('objets', ROOM);
    const target = firstObject(before.out);
    check('la liste des objets répond', before.code === 0 && target !== null, before.err);
    if (target === null) return 1;

    const view = atelier('voir', ROOM, '--vue', 'dessus', '--calques', 'emprises,cartouche');
    const viewImage = imageOf(view);
    const pixelsBefore = path.isAbsolute(viewImage) ? readFileSync(viewImage) : Buffer.alloc(0);

    // Un demi-mètre vers l'ouest ou l'est, du côté où la pièce a de la place.
    const dx = target.x >= 1 ? -0.5 : 0.5;
    const moved = atelier('appliquer', '--lieu', ROOM, 'deplacer', target.id, `dx=${String(dx)}`);
    check(`déplacer ${target.id} de ${String(dx)} m en mémoire`, moved.code === 0, moved.err);
    const after = atelier('objets', ROOM);
    const now = after.out.split('\n').find((line) => line.startsWith(`${target.id}\t`));
    check(
      'la liste des objets a changé',
      after.out !== before.out &&
        (now ?? '').includes(`\t${String(target.x + dx)},${String(target.y)}\t`),
      now,
    );
    const again = atelier('voir', ROOM, '--vue', 'dessus', '--calques', 'emprises,cartouche');
    check('la vue suivante répond', again.code === 0, again.err);
    check(
      'l’image a changé avec le meuble',
      pixelsBefore.length > 0 &&
        path.isAbsolute(imageOf(again)) &&
        !pixelsBefore.equals(readFileSync(imageOf(again))),
    );
    const warm = [again.ms, atelier('voir', ROOM).ms, atelier('voir', ROOM, '--vue', 'libre').ms];
    notes.push(
      `      vues à chaud (commande entière): ${warm.map((ms) => `${String(ms)} ms`).join(', ')}`,
    );

    const listed = atelier('operations');
    check(
      'l’opération est gardée, résolue par fichier',
      listed.out.includes(`"id":"${target.id}"`),
    );
    const reset = atelier('reinitialiser');
    check('reinitialiser oublie tout', reset.out === '{"operations":0}', reset.out);
    check('après oubli, la liste d’origine revient', atelier('objets', ROOM).out === before.out);

    check('lieu inconnu: code 1', atelier('voir', 'nulle-part').code === 1);
    check('option inconnue: code 2', atelier('voir', ROOM, '--zoom', '3').code === 2);
  } finally {
    const stopped = atelier('arreter');
    check('arreter ferme la session', stopped.out === '{"arretee":true}', stopped.out);
    rmSync(STATE, { recursive: true, force: true });
  }
  return failures.length === 0 ? 0 : 1;
}

const code = main();
process.stdout.write(`${[...notes, ...failures].join('\n')}\n`);
process.stdout.write(
  failures.length === 0
    ? "Essai de l'Atelier réussi.\n"
    : `Essai de l'Atelier: ${String(failures.length)} écart(s).\n`,
);
process.exitCode = code;
