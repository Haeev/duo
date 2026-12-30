/**
 * L'Atelier: essai de bout en bout du pilote (`pnpm atelier:essai`, une minute environ avec le
 * démarrage de Chromium et le contrôle du lieu). Il lance sa propre session (dossier
 * `.atelier/essai`, pour ne pas toucher à celle d'un membre au travail).
 *
 * A1 et A2: la planche de `maison-rdc` et sa liste d'objets, un déplacement en mémoire, la liste
 * et l'image changées, les codes de sortie.
 * A3: les places d'une armoire dans `cafe`; une chaise posée par relation; `comparer`; le contrôle
 * de cohérence (un contrôle factice, `ATELIER_CONTROLE`) qui refuse, puis `--malgre`; la source
 * modifiée d'une seule ligne; `pnpm lieu aubrune --verifier` à zéro écart; l'image suivante qui
 * montre l'état enregistré; la chaise retirée et enregistrée; un dépôt sans différence. Puis la page
 * ouverte à la main: enregistrer d'un clic, et ce qu'elle dit une fois rechargée.
 *
 * Il refuse de partir si les données d'Aubrune ont des changements non validés, et les remet en
 * état (git) s'il s'arrête en route. Sort en code 1 au premier écart.
 *
 * Lancé par Node tel quel (types effacés): aucun import d'un autre fichier TypeScript.
 */
import { spawnSync } from 'node:child_process';
import {
  copyFileSync,
  existsSync,
  mkdirSync,
  readFileSync,
  rmSync,
  statSync,
  writeFileSync,
} from 'node:fs';
import path from 'node:path';
import { inflateSync } from 'node:zlib';
import { chromium } from '@playwright/test';
import type {} from '../../src/atelier/types';

const HERE = import.meta.dirname;
const PACKAGE = path.resolve(HERE, '..', '..');
const STATE = path.join(PACKAGE, '.atelier', 'essai');
const PREINSTALLED = '/opt/pw-browsers/chromium';
const ROOM = 'maison-rdc';
/** Ce que l'enregistrement peut toucher: remis en état par git si l'essai s'arrête en route. */
const AUBRUNE = ['donnees/lieux/aubrune', 'donnees-src/lieux/aubrune'];
const CAFE = 'cafe';
const CHAIR = 'essai-atelier-chaise';
/** La chaise au sud de `cafe-chaise-2` regarde la table 1, à l'est: un quart de tour (rotation 3). */
const EXPECTED_TURN = 3;
const CONTROL = path.join(STATE, 'controle-factice.ts');
/** Un contrôle factice: une alerte toujours, une erreur tant que la chaise d'essai est au café. */
const CONTROL_SOURCE = `export function controleAtelier(cible) {
  if (cible.genre !== 'interieur') return [];
  const out = [{ niveau: 'alerte', message: 'contrôle factice de l’essai' }];
  if (cible.interieur.meubles.some((m) => m.id === '${CHAIR}'))
    out.push({ niveau: 'erreur', message: 'chaise d’essai: à enregistrer malgré', meuble: '${CHAIR}' });
  return out;
}
`;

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
    env: {
      ...process.env,
      ATELIER_DOSSIER: STATE,
      INIT_CWD: PACKAGE,
      ATELIER_CONTROLE: CONTROL,
    },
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

/**
 * Les pixels RGBA d'une capture PNG (8 bits, RGBA, non entrelacée: ce que rend l'Atelier).
 * Décodeur minimal, pour comparer deux images à quelques pixels près sans dépendance.
 */
function pixelsOf(file: string): { width: number; data: Buffer } {
  const png = readFileSync(file);
  const width = png.readUInt32BE(16);
  const height = png.readUInt32BE(20);
  if (png[24] !== 8 || png[25] !== 6 || png[28] !== 0)
    throw new Error(`PNG non pris en charge: ${file}`);
  const chunks: Buffer[] = [];
  for (let at = 8; at < png.length;) {
    const size = png.readUInt32BE(at);
    if (png.toString('latin1', at + 4, at + 8) === 'IDAT')
      chunks.push(png.subarray(at + 8, at + 8 + size));
    at += size + 12;
  }
  const raw = inflateSync(Buffer.concat(chunks));
  const stride = width * 4;
  const data = Buffer.alloc(stride * height);
  for (let y = 0; y < height; y++) {
    const filter = raw[y * (stride + 1)] ?? 0;
    for (let i = 0; i < stride; i++) {
      const byte = raw[y * (stride + 1) + 1 + i] ?? 0;
      const a = i >= 4 ? (data[y * stride + i - 4] ?? 0) : 0;
      const b = y > 0 ? (data[(y - 1) * stride + i] ?? 0) : 0;
      const c = i >= 4 && y > 0 ? (data[(y - 1) * stride + i - 4] ?? 0) : 0;
      let predicted = 0;
      if (filter === 1) predicted = a;
      else if (filter === 2) predicted = b;
      else if (filter === 3) predicted = (a + b) >> 1;
      else if (filter === 4) {
        const base = a + b - c;
        const pa = Math.abs(base - a);
        const pb = Math.abs(base - b);
        const pc = Math.abs(base - c);
        predicted = pa <= pb && pa <= pc ? a : pb <= pc ? b : c;
      }
      data[y * stride + i] = (byte + predicted) & 0xff;
    }
  }
  return { width, data };
}

/**
 * Le nombre de pixels qui diffèrent entre deux captures de même taille (Infinity sinon).
 * Deux vues successives d'une même session diffèrent de quelques dizaines de pixels (rendu
 * logiciel); une chaise en couvre des centaines.
 */
function differingPixels(first: string, second: string): number {
  const a = pixelsOf(first);
  const b = pixelsOf(second);
  if (a.width !== b.width || a.data.length !== b.data.length) return Infinity;
  let count = 0;
  for (let i = 0; i < a.data.length; i += 4)
    if (a.data.readUInt32BE(i) !== b.data.readUInt32BE(i)) count++;
  return count;
}

/** Au-delà, deux vues ne montrent pas la même scène. */
const SAME_VIEW_PIXELS = 200;

function git(...args: string[]): string {
  const done = spawnSync('git', args, { cwd: PACKAGE, encoding: 'utf8' });
  return done.stdout.trim();
}

/** Les fichiers d'Aubrune qui diffèrent du dépôt (vide: rien à signaler). */
function aubruneChanges(): string {
  return git('status', '--porcelain', '--', ...AUBRUNE);
}

/** L'édition (A3), sur le café: essayer, regarder, comparer, enregistrer, défaire. */
function edition(): void {
  const timings: string[] = [];
  const places = atelier('places', 'armoire', '--dans', CAFE, '--max', '5');
  const placesData = json(places).diagnostic as
    { possibles?: number; places?: unknown[] } | undefined;
  check(
    'places d’une armoire au café: une image et des places classées',
    places.code === 0 && path.isAbsolute(imageOf(places)) && (placesData?.possibles ?? 0) > 0,
    places.err,
  );
  timings.push(`places ${String(places.ms)} ms`);

  const look = (): Run =>
    atelier('voir', CAFE, '--vue', 'dessus', '--calques', 'emprises,cartouche');
  const before = look();
  // Copiée: les vues suivantes réécrivent le même fichier.
  const imageBefore = path.isAbsolute(imageOf(before)) ? path.join(STATE, 'avant.png') : null;
  if (imageBefore !== null) copyFileSync(imageOf(before), imageBefore);

  const posed = atelier(
    'poser',
    CHAIR,
    'chaise',
    '--dans',
    CAFE,
    '--a-cote-de',
    'cafe-chaise-2',
    '--cote',
    'sud',
    '--face-a',
    'cafe-table-1',
    '--pourquoi',
    'chaise de l’essai de l’Atelier, retirée aussitôt',
  );
  const resolved = (
    json(posed).resolutions as { x?: number; y?: number; rotation?: number }[] | undefined
  )?.[0];
  check(
    'poser par relation: au sud de la chaise 2, tournée vers la table 1',
    posed.code === 0 &&
      resolved?.x === 1.5 &&
      resolved.y === 4.5 &&
      resolved.rotation === EXPECTED_TURN,
    posed.err || JSON.stringify(resolved),
  );
  timings.push(`essayer (poser et voir) ${String(posed.ms)} ms`);
  check('rien n’est encore écrit', aubruneChanges() === '', aubruneChanges());

  const compared = atelier('comparer', '--dans', CAFE);
  const report = json(compared).diagnostic as
    { changements?: unknown[]; controle?: { niveau: string }[] } | undefined;
  check(
    'comparer: une image, un changement, le contrôle de cohérence lu',
    compared.code === 0 &&
      path.isAbsolute(imageOf(compared)) &&
      report?.changements?.length === 1 &&
      (report.controle ?? []).some((c) => c.niveau === 'erreur'),
    compared.err || compared.out.slice(0, 300),
  );
  timings.push(`comparer ${String(compared.ms)} ms`);

  const refused = atelier('enregistrer');
  check(
    'enregistrer: refusé par l’erreur du contrôle (code 1), rien d’écrit',
    refused.code === 1 && json(refused).raison === 'controle' && aubruneChanges() === '',
    refused.out.slice(0, 300),
  );
  const saved = atelier('enregistrer', '--malgre', 'essai de l’Atelier');
  check(
    'enregistrer --malgre: écrit',
    saved.code === 0 && json(saved).enregistre === true,
    saved.out.slice(0, 300),
  );
  timings.push(`enregistrer ${String(saved.ms)} ms`);
  const numstat = git(
    'diff',
    '--numstat',
    '--',
    `donnees-src/lieux/aubrune/plan/interieurs/${CAFE}.json`,
  );
  check('la source du plan change d’une seule ligne ajoutée', numstat.startsWith('1	0	'), numstat);
  const verify = spawnSync(
    process.execPath,
    [path.join(PACKAGE, 'outils', 'lieu.ts'), 'aubrune', '--verifier'],
    {
      cwd: PACKAGE,
      encoding: 'utf8',
    },
  );
  check(
    'pnpm lieu aubrune --verifier: zéro fichier à réécrire',
    verify.status === 0 && verify.stdout.includes(' 0 à réécrire, 0 erreur'),
    verify.stdout
      .split('\n')
      .filter((l) => l.includes('à réécrire'))
      .join(' '),
  );

  const after = look();
  const state = json(after).diagnostic as { operations?: number } | undefined;
  check(
    'l’image suivante montre l’état enregistré (image changée, plus rien en attente)',
    after.code === 0 &&
      imageBefore !== null &&
      differingPixels(imageBefore, imageOf(after)) > SAME_VIEW_PIXELS &&
      state?.operations === 0,
    imageBefore === null
      ? 'pas d’image avant'
      : `${String(differingPixels(imageBefore, imageOf(after)))} pixels changés`,
  );
  timings.push(`voir après l’enregistrement ${String(after.ms)} ms`);

  const removed = atelier('retirer', CHAIR, '--dans', CAFE, '--sans-image');
  const resaved = atelier('enregistrer');
  check(
    'retirer puis enregistrer (le contrôle factice n’a plus d’erreur)',
    removed.code === 0 && resaved.code === 0,
    removed.err || resaved.out.slice(0, 300),
  );
  check('le dépôt est sans différence', aubruneChanges() === '', aubruneChanges());
  const back = look();
  const gap =
    imageBefore !== null && path.isAbsolute(imageOf(back))
      ? differingPixels(imageBefore, imageOf(back))
      : Infinity;
  check(
    'l’image revient à celle d’avant',
    gap <= SAME_VIEW_PIXELS,
    `${String(gap)} pixels changés`,
  );
  notes.push(
    `      pixels changés après le retrait: ${String(gap)} (seuil ${String(SAME_VIEW_PIXELS)})`,
  );
  notes.push(`      latences (commande entière): ${timings.join(', ')}`);
}

/**
 * La page ouverte à la main: tourner une chaise du café, cliquer « Enregistrer », et lire dans la
 * page rechargée ce que l'enregistrement a dit. La chaise revient ensuite par la commande.
 */
async function handPage(): Promise<void> {
  const chair = 'cafe-chaise-2';
  const url = atelier('page', CAFE).out;
  const browser = await chromium.launch(
    existsSync(PREINSTALLED) ? { executablePath: PREINSTALLED } : {},
  );
  try {
    const page = await browser.newPage({ viewport: { width: 1600, height: 1100 } });
    await page.goto(url, { timeout: 120_000 });
    await page.waitForFunction(() => window.atelier !== undefined, null, { timeout: 120_000 });
    await page.evaluate(
      ([room, id]) => {
        window.atelier?.ouvrir(room ?? '');
        window.atelier?.appliquer([{ op: 'tourner', id: id ?? '', quarts: 1 }]);
      },
      [CAFE, chair],
    );
    // Fermée sans enregistrer: la page suivante propose de reprendre, et enregistre.
    const kept = path.join(STATE, 'en-attente.page.json');
    for (let i = 0; i < 300 && !existsSync(kept); i += 1) await page.waitForTimeout(200);
    check('page à la main: la session garde ses opérations à mesure', existsSync(kept));
    page.once('dialog', (dialog) => void dialog.accept());
    await page.goto('about:blank');
    const questions: string[] = [];
    page.on('dialog', (dialog) => {
      questions.push(dialog.message());
      void dialog.accept();
    });
    await page.goto(url, { timeout: 120_000 });
    await page
      .waitForFunction(() => window.atelier?.operations().length === 1, null, { timeout: 120_000 })
      .catch(() => undefined);
    check(
      'page à la main fermée sans enregistrer: la suivante propose ses opérations, et les reprend',
      questions.some((q) => q.includes(`tourner ${chair}`) || q.includes(`deplacer ${chair}`)) &&
        (await page.evaluate(() => window.atelier?.operations().length)) === 1,
      questions.join(' | '),
    );
    await page.getByRole('button', { name: 'Enregistrer' }).click();
    const told = page.getByText('Enregistré: 1 opération(s).');
    await told.waitFor({ timeout: 120_000 }).catch(() => undefined);
    check(
      'page à la main: enregistrée, rechargée, elle dit ce qui a été fait',
      await told.isVisible(),
      (await page.locator('#panneau').textContent())?.slice(0, 200),
    );
    check('page à la main: la source est écrite', aubruneChanges() !== '');
    check('page à la main: enregistrée, plus rien n’est gardé', !existsSync(kept));
  } finally {
    await browser.close();
  }
  atelier('tourner', chair, '--dans', CAFE, '--quarts', '3', '--sans-image');
  atelier('enregistrer', '--malgre', 'essai de l’Atelier');
  check('page à la main: la chaise revient, le dépôt est sans différence', aubruneChanges() === '');
}

async function main(): Promise<number> {
  rmSync(STATE, { recursive: true, force: true });
  if (aubruneChanges() !== '') {
    failures.push(
      `ÉCHEC les données d'Aubrune ont des changements non validés:\n${aubruneChanges()}`,
    );
    return 1;
  }
  mkdirSync(STATE, { recursive: true });
  writeFileSync(CONTROL, CONTROL_SOURCE);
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

    // La berge du soir: eau, vent et nuages. Une autre vue passe entre les deux.
    const shore = ['voir', 'aubrune', '--fige', '--cible', '160,130', '--heure', '18:00'];
    const frozen = ['un', 'deux'].map((name) => {
      const file = path.join(STATE, `fige-${name}.png`);
      const done = atelier(...shore, '--calques', 'aucun', '--sortie', file);
      atelier('voir', 'aubrune', '--cible', '204,102', '--heure', '22:00');
      return done.code === 0 ? file : '';
    });
    const apart = frozen.includes('') ? -1 : differingPixels(frozen[0] ?? '', frozen[1] ?? '');
    check('voir --fige: deux fois la même image, point pour point', apart === 0, String(apart));

    check('lieu inconnu: code 1', atelier('voir', 'nulle-part').code === 1);
    check('option inconnue: code 2', atelier('voir', ROOM, '--zoom', '3').code === 2);

    edition();
    await handPage();
  } finally {
    const stopped = atelier('arreter');
    check('arreter ferme la session', stopped.out === '{"arretee":true}', stopped.out);
    rmSync(STATE, { recursive: true, force: true });
    // Un essai arrêté en route ne laisse pas la chaise d'essai dans les données.
    if (aubruneChanges() !== '') {
      git('checkout', '--', ...AUBRUNE);
      failures.push(
        'ÉCHEC des données d’Aubrune étaient restées modifiées: remises en état par git',
      );
    }
  }
  return failures.length === 0 ? 0 : 1;
}

const code = await main();
process.stdout.write(`${[...notes, ...failures].join('\n')}\n`);
process.stdout.write(
  failures.length === 0
    ? "Essai de l'Atelier réussi.\n"
    : `Essai de l'Atelier: ${String(failures.length)} écart(s).\n`,
);
process.exitCode = code;
