/**
 * L'Atelier, outil A2: le pilote en ligne de commande (`pnpm atelier <commande>`, ou plus vite
 * `node outils/atelier/pilote.ts <commande>`). Une commande, une image et un diagnostic en retour.
 *
 * Il traduit la commande en appels de `window.atelier` (page `atelier.html`, types dans
 * `src/atelier/types.ts`) et les envoie à la session (`serveur.ts`), qu'il lance au besoin et qui
 * reste ouverte: Vite et Chromium ne démarrent qu'une fois. État de la session dans
 * `<paquet>/.atelier/` (ignoré par git): un worktree, une session, un port libre.
 *
 * Sorties: une ligne de JSON compact sur la sortie standard (chemins d'images absolus), les
 * erreurs sur la sortie d'erreur. Codes de sortie: 0 réussi, 1 commande refusée par l'Atelier,
 * 2 commande mal écrite, 3 session en panne.
 *
 * Lancé par Node tel quel (types effacés): aucun import d'un autre fichier TypeScript, sauf le
 * module du catalogue (`catalogue.ts`), chargé à la demande par la seule commande `catalogue`.
 */
import { spawn, spawnSync } from 'node:child_process';
import {
  closeSync,
  existsSync,
  mkdirSync,
  openSync,
  readFileSync,
  rmSync,
  statSync,
  writeFileSync,
} from 'node:fs';
import { request as httpRequest } from 'node:http';
import path from 'node:path';
import { direUneFois } from './dire.ts';
import { attendreFin, attendreVoisine, type Ping, type Voisine } from './fin-de-session.ts';
import type * as Donnees from '../analyse/donnees.ts';
import type {
  ApplyReport,
  CameraOptions,
  Corner,
  LayerParams,
  MomentOptions,
  NeighbourSide,
  ObjectSheet,
  Operation,
  Placement,
  PlacesOptions,
  PlancheOptions,
  Side,
  SourceOperation,
  ViewOptions,
  WitnessOptions,
} from '../../src/atelier/types';

const HERE = import.meta.dirname;
const PACKAGE = path.resolve(HERE, '..', '..');
/** État de la session; `ATELIER_DOSSIER` en ouvre une autre à côté (l'essai de l'outil). */
const STATE = path.resolve(PACKAGE, process.env.ATELIER_DOSSIER ?? '.atelier');
const SESSION = path.join(STATE, 'session.json');
const LOCK = path.join(STATE, 'demarrage.verrou');
const SERVER = path.join(HERE, 'serveur.ts');
/** Dossier d'où la commande a été tapée (`pnpm` se place dans le paquet). */
const CALLER = process.env.INIT_CWD ?? process.cwd();

const PILOT = {
  startTimeoutMs: 120_000,
  pingTimeoutMs: 2000,
  callTimeoutMs: 200_000,
  size: { largeur: 960, hauteur: 540 },
  layers: ['cartouche'],
} as const;

const HELP = `L'Atelier: voir le jeu en vrai pour placer juste. Une commande, une image, un diagnostic.

  pnpm atelier voir <lieu|intérieur> [options]      une image et son diagnostic
      --vue jeu|dessus|libre|oeil    caméra du jeu (défaut), plan à l'échelle, orbite, hauteur d'œil
      --cible x,y | --objet id       point visé (repère ouvert) ou objet visé
      --largeur m  --lacet deg  --hauteur deg       largeur de vue, cap (0: nord en haut), plongée
      --temoin 0|1                   vue oeil: le regard de ce témoin
      --interface                    la vraie interface du jeu par-dessus, vue par le témoin 0
                                     (bulles des habitants, HUD); forcer une demande du jour:
                                     --faits demandes.<lieu>.jour=<n>,demandes.<lieu>.du-jour=<id>,demandes.<lieu>.etat=open
      --fige                         eau, vent et nuages au même instant: deux images se comparent
                                     au pixel près, avant et après (rouvre la page: plus lent)
      --heure hh:mm --jour n --saison printemps|ete|automne|hiver --meteo clair|couvert|pluie|brume|neige|orage
      --acte n --pieces toutes|a,b --verrous tous|a,b --faits cle=valeur,cle=valeur
      --calques a,b,c                calques par-dessus (défaut: cartouche; « aucun »: image nue)
      --pose type[:rotation]         meuble essayé par le calque pose (défaut: chaise)
      --selection id                 objet entouré par le calque selection
      --taille 960x540  --sortie chemin.png|.webp
  pnpm atelier planche <intérieur>                   plan à l'échelle, caméra du jeu, quatre trois quarts
  pnpm atelier planche <lieu> --cible x,y --rayon r  la même pour un endroit du dehors
  pnpm atelier objets <lieu|intérieur> [--pres x,y,r] [--json]   liste des objets posés
  pnpm atelier fiche <lieu|intérieur> <id>           la fiche d'un objet
  pnpm atelier fiche <type>                          la fiche d'un meuble du catalogue (comme catalogue --fiche)

  Catalogue des meubles (outil C2): tous à la même échelle, à côté des témoins.
  pnpm atelier catalogue [--famille f] [--cherche mot] [--types a,b] [--par 12] [--sortie dossier] [--webp]
      des planches par famille dans le rendu encré (défaut: .atelier/catalogue/), un JSON par planche
  pnpm atelier catalogue --fiche <type> [--sortie chemin.png|.webp]   un meuble: dessus, face, profil, jeu
  pnpm atelier catalogue --index                     réécrit docs/production/atelier/catalogue.md
  pnpm atelier catalogue --controle [--json] [--releve] [--famille f] [--cherche mot] [--types a,b]
      contrôle des fiches (plages: donnees-src/pose/mesures.json); --releve réécrit le relevé
      docs/jeux/jeu-1/refonte/controle-meubles.md
  pnpm atelier appliquer <fichier.json | '[{...}]' | op id cle=valeur...> [--lieu <lieu|intérieur>]
      ops: poser <id> <type> x=.. y=.. [rotation=0..3] [pourquoi="..."]
           deplacer <id> [x=.. y=..] [dx=.. dy=..] [rotation=..]
           tourner <id> [quarts=1 | rotation=..]     retirer <id>
      En mémoire seulement: rien n'est écrit dans donnees/. Les coordonnées sont celles de
      l'espace ouvert (--lieu, sinon le dernier ouvert).
  pnpm atelier operations                            les opérations en mémoire, résolues par fichier
  pnpm atelier reinitialiser                         oublie toutes les opérations

  Édition (outil A3): essayer en mémoire, regarder, comparer, puis enregistrer dans la source.
  pnpm atelier poser <id> <type> --dans <intérieur> --pourquoi "..." [place] [--quand <condition>]
  pnpm atelier deplacer <id> [--dans ..] [place] [--dx m --dy m] [--pourquoi "..."] [--quand <condition>]
      --quand: dehors seulement, une condition nommée de dehors/conditions.json (fête ou fait de
      l'histoire), écrite en « quand » à l'enregistrement; en mémoire l'objet reste montré
  pnpm atelier tourner <id> [--dans ..] --rotation 0..3 | --quarts n | --face-a <id>
  pnpm atelier retirer <id> [--dans ..]
      place, en coordonnées ou en relations (combinables, résolues et expliquées en retour):
      --x m --y m  --rotation 0..3
      --contre-mur nord|est|sud|ouest [--le-long m|milieu]   dos au mur, centre à m du bout ouest ou nord
      --a-cote-de <id> [--cote nord|est|sud|ouest|devant|derriere|gauche|droite] [--ecart m]
      --face-a <id>      tourné vers ce meuble        --sur <id>     sur son plateau (pose seulement)
      --piece <nom> [--coin centre|nord-ouest|nord-est|sud-ouest|sud-est]
      --decaler est 0.5  un pas à la fin              --libre        sans aimantation
      Aimantation par défaut: demi-case, murs (le dos touche le mur), bords des voisins.
      --sans-image (pas d'image en retour), --sortie chemin.png
  pnpm atelier places <type> --dans <intérieur> [--piece nom] [--rotation n] [--pour id] [--max n]
      toutes les places où ce meuble tient (règle de pose du jeu), en image et en liste classée
      au moment par défaut, ou à celui des options de « voir » (--acte, --pieces toutes...)
  pnpm atelier comparer [--dans ..]                  avant et après les opérations en attente, côte à côte
  pnpm atelier annuler                               défait la dernière opération en attente
  pnpm atelier abandonner                            oublie toutes les opérations en attente
  pnpm atelier enregistrer [--malgre "raison"]       écrit dans la source du plan, refabrique, recharge
  pnpm atelier temoin <lieu|intérieur> debout x,y [cap] | assis <objet> [place] | couche <objet> [place] | a-bord <véhicule> [place] | range
      [--temoin 0|1]                                 pose un personnage témoin (il reste jusqu'à « range »)
      [--geste <clip> [--instant s]]                 debout: joue ce geste, figé à cet instant (0 par défaut)
      [--en-main <objet>] [--vitesse m/s]            debout: objet de la barre en main, allure (marche 1,5)
  Vues du monde (outil E2): calculées sans session, depuis le vrai code du jeu.
  pnpm atelier journee <lieu> [--jour n] [--saison s] [--acte n (défaut: village au complet, arrivées comprises)] [--meteo m] [--pas 60] [--heures 6,9,12,15,18,21]
      [--sortie img] [--json]    qui est où à quelle heure (tableau, planches du dessus, diagnostic)
  pnpm atelier graphe quetes <lieu> [suite] [--sortie img] [--json] [--markdown]
      suites, étapes, ce qu'elles demandent et débloquent, jour au plus tôt; --markdown réécrit
      docs/jeux/jeu-1/refonte/graphe-quetes-<lieu>.md
  pnpm atelier etat                                  session, lieux, intérieurs et calques connus
  pnpm atelier page [lieu|intérieur]                 l'adresse de la page à ouvrir dans un navigateur
  pnpm atelier arreter                               ferme la session (Vite et Chromium)
  pnpm atelier aide

Repère: un intérieur ouvert se lit dans ses propres coordonnées (celles de son fichier), un lieu
dans celles de sa carte. x vers l'est, y vers le sud, en mètres. Rotation: 0 façade au sud, 1 à
l'est, 2 au nord, 3 à l'ouest. Détails et exemples: outils/atelier/README.md
`;

class UsageError extends Error {}
class SessionError extends Error {}
class CommandError extends Error {}

// ---------------------------------------------------------------------------------------------
// Lecture de la commande

interface Parsed {
  readonly words: readonly string[];
  readonly options: ReadonlyMap<string, string>;
}

const FLAGS = new Set([
  'json',
  'markdown',
  'libre',
  'sans-image',
  'index',
  'controle',
  'releve',
  'webp',
  'interface',
  'fige',
]);

function parse(argv: readonly string[]): Parsed {
  const words: string[] = [];
  const options = new Map<string, string>();
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i] ?? '';
    if (!arg.startsWith('--')) {
      words.push(arg);
      continue;
    }
    const equals = arg.indexOf('=');
    const name = equals < 0 ? arg.slice(2) : arg.slice(2, equals);
    if (FLAGS.has(name)) {
      options.set(name, 'oui');
      continue;
    }
    let value = equals < 0 ? argv[i + 1] : arg.slice(equals + 1);
    if (value === undefined) throw new UsageError(`option --${name}: valeur attendue`);
    if (equals < 0) i += 1;
    // `--decaler est 0.5`: la direction et la distance en deux mots.
    const following = argv[i + 1];
    if (
      name === 'decaler' &&
      !/[\s:]/.test(value) &&
      following !== undefined &&
      /^-?\d/.test(following)
    ) {
      value = `${value} ${following}`;
      i += 1;
    }
    options.set(name, value);
  }
  return { words, options };
}

/** `--en-main <objet> [--vitesse m/s]` d'un témoin debout: l'objet de la barre et l'allure. */
function carryOptions(parsed: Parsed): { enMain?: string; vitesse?: number } {
  const item = parsed.options.get('en-main');
  const speed = parsed.options.get('vitesse');
  return {
    ...(item === undefined ? {} : { enMain: item }),
    ...(speed === undefined ? {} : { vitesse: number(speed, 'vitesse') }),
  };
}

/** `--geste <clip> [--instant s]` d'un témoin debout. */
function gestureOptions(parsed: Parsed): { geste?: string; instant?: number } {
  const clip = parsed.options.get('geste');
  const at = parsed.options.get('instant');
  if (clip === undefined) {
    if (at !== undefined) throw new UsageError('temoin: --instant va avec --geste');
    return {};
  }
  return { geste: clip, ...(at === undefined ? {} : { instant: number(at, 'instant') }) };
}

function allow(parsed: Parsed, command: string, names: readonly string[]): void {
  for (const name of parsed.options.keys())
    if (!names.includes(name))
      throw new UsageError(
        `${command}: option inconnue --${name} (admises: ${names.map((n) => `--${n}`).join(' ')})`,
      );
}

function number(text: string, what: string): number {
  const value = Number(text.replace(',', '.'));
  if (text.trim() === '' || !Number.isFinite(value))
    throw new UsageError(`${what}: nombre attendu, reçu « ${text} »`);
  return value;
}

function numbers(text: string, count: number, what: string): number[] {
  const parts = text.split(/[,;x]/);
  if (parts.length !== count)
    throw new UsageError(
      `${what}: ${String(count)} nombres séparés par des virgules, reçu « ${text} »`,
    );
  return parts.map((part) => number(part, what));
}

function list(text: string): string[] {
  return text
    .split(',')
    .map((item) => item.trim())
    .filter((item) => item !== '');
}

function pickOne<T extends string>(text: string, values: readonly T[], what: string): T {
  const found = values.find((value) => value === text);
  if (found === undefined)
    throw new UsageError(`${what}: « ${text} » inconnu (${values.join(', ')})`);
  return found;
}

function witnessIndex(text: string | undefined): 0 | 1 {
  if (text === undefined || text === '0') return 0;
  if (text === '1') return 1;
  throw new UsageError(`--temoin: 0 ou 1, reçu « ${text} »`);
}

const MOMENT_OPTIONS = ['heure', 'jour', 'saison', 'meteo', 'acte', 'pieces', 'verrous', 'faits'];

function momentOf(options: ReadonlyMap<string, string>): MomentOptions {
  const hour = options.get('heure');
  const day = options.get('jour');
  const season = options.get('saison');
  const weather = options.get('meteo');
  const act = options.get('acte');
  const rooms = options.get('pieces');
  const locks = options.get('verrous');
  const facts = options.get('faits');
  const parsedFacts: Record<string, string | number | boolean> = {};
  for (const pair of facts === undefined ? [] : list(facts)) {
    const at = pair.indexOf('=');
    if (at <= 0) throw new UsageError(`--faits: cle=valeur attendu, reçu « ${pair} »`);
    const raw = pair.slice(at + 1);
    parsedFacts[pair.slice(0, at)] =
      raw === 'true'
        ? true
        : raw === 'false'
          ? false
          : /^-?\d+(\.\d+)?$/.test(raw)
            ? Number(raw)
            : raw;
  }
  return {
    ...(hour === undefined ? {} : { heure: hour }),
    ...(day === undefined ? {} : { jour: number(day, '--jour') }),
    ...(season === undefined
      ? {}
      : { saison: pickOne(season, ['printemps', 'ete', 'automne', 'hiver'], '--saison') }),
    ...(weather === undefined
      ? {}
      : {
          meteo: pickOne(
            weather,
            ['clair', 'couvert', 'pluie', 'brume', 'neige', 'orage'],
            '--meteo',
          ),
        }),
    ...(act === undefined ? {} : { acte: number(act, '--acte') }),
    ...(rooms === undefined ? {} : { pieces: rooms === 'toutes' ? 'toutes' : list(rooms) }),
    ...(locks === undefined ? {} : { verrous: locks === 'tous' ? 'tous' : list(locks) }),
    ...(facts === undefined ? {} : { faits: parsedFacts }),
  };
}

function cameraOf(options: ReadonlyMap<string, string>): CameraOptions {
  const view = options.get('vue');
  const target = options.get('cible');
  const object = options.get('objet');
  const width = options.get('largeur');
  const yaw = options.get('lacet');
  const pitch = options.get('hauteur');
  const witness = options.get('temoin');
  if (target !== undefined && object !== undefined)
    throw new UsageError('--cible et --objet: l’un ou l’autre');
  const [x, y] = target === undefined ? [] : numbers(target, 2, '--cible');
  return {
    vue: view === undefined ? 'jeu' : pickOne(view, ['jeu', 'dessus', 'libre', 'oeil'], '--vue'),
    ...(x === undefined || y === undefined ? {} : { cible: { x, y } }),
    ...(object === undefined ? {} : { objet: object }),
    ...(width === undefined ? {} : { largeur: number(width, '--largeur') }),
    ...(yaw === undefined ? {} : { lacet: number(yaw, '--lacet') }),
    ...(pitch === undefined ? {} : { hauteur: number(pitch, '--hauteur') }),
    ...(witness === undefined ? {} : { temoin: witnessIndex(witness) }),
  };
}

function place(parsed: Parsed, command: string): string {
  const id = parsed.words[1];
  if (id === undefined)
    throw new UsageError(
      `${command}: il manque le lieu ou l'intérieur (pnpm atelier etat les liste)`,
    );
  return id;
}

/** Où écrire l'image: le chemin demandé (depuis le dossier d'appel), sinon `.atelier/images/`. */
function outputOf(parsed: Parsed, name: string): { file: string; format: 'png' | 'webp' } {
  const asked = parsed.options.get('sortie');
  const file =
    asked === undefined
      ? path.join(STATE, 'images', `${name.replace(/[^a-z0-9-]+/gi, '-')}.png`)
      : path.resolve(CALLER, asked);
  const ext = path.extname(file).toLowerCase();
  if (ext !== '.png' && ext !== '.webp')
    throw new UsageError(`--sortie: une image .png ou .webp, reçu « ${file} »`);
  return { file, format: ext === '.webp' ? 'webp' : 'png' };
}

interface Call {
  readonly methode: string;
  readonly args: readonly unknown[];
}

interface Plan {
  readonly appels: readonly Call[];
  readonly sortie: string | null;
  /** Mise en forme de la réponse pour la sortie standard (`all`: le résultat de chaque appel). */
  readonly print: (
    result: unknown,
    image: string | null,
    ms: number,
    all?: readonly unknown[],
  ) => string;
  /** Code de sortie d'une réponse reçue (0 par défaut): un refus de la source vaut 1. */
  readonly exitCode?: (result: unknown) => number;
}

function compact(result: unknown, image: string | null, ms: number): string {
  const base =
    typeof result === 'object' && result !== null && !Array.isArray(result)
      ? result
      : { resultat: result };
  return JSON.stringify({ ...(image === null ? {} : { image }), ...base, ms });
}

function quartersOf(value: string, what: string): 0 | 1 | 2 | 3 {
  const n = number(value, what);
  if (n !== 0 && n !== 1 && n !== 2 && n !== 3)
    throw new UsageError(`${what}: 0, 1, 2 ou 3, reçu « ${value} »`);
  return n;
}

/** Une opération tapée en ligne: `deplacer chaise-1 dx=0.5`, `poser id type x=1 y=2 rotation=1`. */
function inlineOperation(words: readonly string[]): Operation {
  const [kind, id, ...rest] = words;
  if (kind === undefined || id === undefined)
    throw new UsageError('appliquer: opération et identifiant attendus');
  const fields = new Map<string, string>();
  const bare: string[] = [];
  for (const word of rest) {
    const at = word.indexOf('=');
    if (at <= 0) bare.push(word);
    else fields.set(word.slice(0, at), word.slice(at + 1));
  }
  const num = (name: string): number | undefined => {
    const value = fields.get(name);
    return value === undefined ? undefined : number(value, `${kind} ${name}`);
  };
  const rotation = fields.get('rotation');
  const turn = rotation === undefined ? {} : { rotation: quartersOf(rotation, 'rotation') };
  if (kind === 'retirer') return { op: 'retirer', id };
  if (kind === 'tourner') {
    const quarters = num('quarts');
    return { op: 'tourner', id, ...turn, ...(quarters === undefined ? {} : { quarts: quarters }) };
  }
  if (kind === 'deplacer') {
    const out: Record<string, number> = {};
    for (const name of ['x', 'y', 'dx', 'dy']) {
      const value = num(name);
      if (value !== undefined) out[name] = value;
    }
    return { op: 'deplacer', id, ...out, ...turn };
  }
  if (kind === 'poser') {
    const type = bare[0] ?? fields.get('type');
    const x = num('x');
    const y = num('y');
    if (type === undefined || x === undefined || y === undefined)
      throw new UsageError('poser: attendu « poser <id> <type> x=.. y=.. [rotation=..] »');
    const why = fields.get('pourquoi');
    const on = fields.get('sur');
    const group = fields.get('groupe');
    const room = fields.get('interieur');
    return {
      op: 'poser',
      id,
      type,
      x,
      y,
      ...turn,
      ...(why === undefined ? {} : { pourquoi: why }),
      ...(on === undefined ? {} : { sur: /^-?\d+(\.\d+)?$/.test(on) ? Number(on) : on }),
      ...(group === undefined ? {} : { groupe: group }),
      ...(room === undefined ? {} : { interieur: room }),
    };
  }
  throw new UsageError(
    `appliquer: opération inconnue « ${kind} » (poser, deplacer, tourner, retirer)`,
  );
}

function operationsOf(words: readonly string[]): unknown {
  const first = words[0];
  if (first === undefined)
    throw new UsageError('appliquer: un fichier .json, du JSON, ou une opération');
  const inlineJson = first.trimStart().startsWith('[') || first.trimStart().startsWith('{');
  const file = path.resolve(CALLER, first);
  if (!inlineJson && !(first.endsWith('.json') && existsSync(file))) {
    if (first.endsWith('.json')) throw new UsageError(`appliquer: fichier introuvable: ${file}`);
    return [inlineOperation(words)];
  }
  let data: unknown;
  try {
    data = JSON.parse(inlineJson ? words.join(' ') : readFileSync(file, 'utf8'));
  } catch (error) {
    throw new UsageError(
      `appliquer: JSON illisible (${error instanceof Error ? error.message : String(error)})`,
    );
  }
  return Array.isArray(data) ? data : [data];
}

function sheetLine(sheet: ObjectSheet): string {
  const where = `${String(sheet.x)},${String(sheet.y)}`;
  const size = `${String(sheet.emprise.l)}x${String(sheet.emprise.p)}`;
  const flags = [
    sheet.present ? '' : 'absent',
    sheet.sur === undefined ? '' : `sur ${String(sheet.sur)}`,
    sheet.source === null ? 'déduit' : '',
  ]
    .filter((flag) => flag !== '')
    .join(', ');
  return [
    sheet.id,
    sheet.type,
    where,
    `rot ${String(sheet.rotation)}`,
    size,
    sheet.couche,
    flags,
    sheet.pourquoi ?? '',
  ].join('\t');
}

const SIDES: readonly Side[] = ['nord', 'est', 'sud', 'ouest'];
const NEIGHBOUR_SIDES: readonly NeighbourSide[] = [
  ...SIDES,
  'devant',
  'derriere',
  'gauche',
  'droite',
];
const CORNERS: readonly Corner[] = ['centre', 'nord-ouest', 'nord-est', 'sud-ouest', 'sud-est'];
const PLACE_OPTIONS = [
  'x',
  'y',
  'rotation',
  'contre-mur',
  'le-long',
  'a-cote-de',
  'cote',
  'ecart',
  'face-a',
  'sur',
  'piece',
  'coin',
  'decaler',
  'libre',
];
const EDIT_OPTIONS = ['dans', 'sans-image', 'sortie'];
/** La vue rendue après une opération: le plan à l'échelle, l'objet entouré. */
const EDIT_VIEW: ViewOptions = {
  camera: { vue: 'dessus', lacet: 0 },
  calques: ['grille', 'emprises', 'portes', 'selection', 'cartouche'],
  taille: { largeur: 960, hauteur: 640 },
};

/** La place dite en options (coordonnées et relations), telle que la page la résout. */
function placementOf(options: ReadonlyMap<string, string>): Placement {
  const get = (name: string): string | undefined => options.get(name);
  const wall = get('contre-mur');
  const along = get('le-long');
  const side = get('cote');
  const gap = get('ecart');
  const corner = get('coin');
  const shift = get('decaler');
  let decaler: Placement['decaler'];
  if (shift !== undefined) {
    const [towards, metres] = shift.split(/[\s:]+/);
    decaler = {
      vers: pickOne(towards ?? '', SIDES, '--decaler'),
      m: number(metres ?? '', '--decaler (distance en m après la direction)'),
    };
  }
  const neighbour = get('a-cote-de');
  if (neighbour === undefined && (side !== undefined || gap !== undefined))
    throw new UsageError('--cote et --ecart vont avec --a-cote-de <id>');
  if (wall === undefined && along !== undefined)
    throw new UsageError('--le-long va avec --contre-mur');
  const facing = get('face-a');
  const on = get('sur');
  const piece = get('piece');
  return {
    ...(wall === undefined ? {} : { contreMur: pickOne(wall, SIDES, '--contre-mur') }),
    ...(along === undefined
      ? {}
      : { leLong: along === 'milieu' ? 'milieu' : number(along, '--le-long') }),
    ...(neighbour === undefined ? {} : { aCoteDe: neighbour }),
    ...(side === undefined ? {} : { cote: pickOne(side, NEIGHBOUR_SIDES, '--cote') }),
    ...(gap === undefined ? {} : { ecart: number(gap, '--ecart') }),
    ...(facing === undefined ? {} : { faceA: facing }),
    ...(on === undefined ? {} : { sur: on }),
    ...(piece === undefined ? {} : { piece }),
    ...(corner === undefined ? {} : { coin: pickOne(corner, CORNERS, '--coin') }),
    ...(decaler === undefined ? {} : { decaler }),
    ...(options.has('libre') ? { aimanter: false } : {}),
  };
}

function optionalNumber(options: ReadonlyMap<string, string>, name: string): number | undefined {
  const value = options.get(name);
  return value === undefined ? undefined : number(value, `--${name}`);
}

/** Une opération d'édition: elle s'applique en mémoire, puis la vue du dessus la montre. */
function editPlan(parsed: Parsed, operation: Operation): Plan {
  const where = parsed.options.get('dans');
  const quiet = parsed.options.has('sans-image');
  const out = outputOf(parsed, `${operation.op}-${operation.id}`);
  const applyIndex = where === undefined ? 0 : 1;
  return {
    appels: [
      ...(where === undefined ? [] : [{ methode: 'ouvrir', args: [where] }]),
      { methode: 'appliquer', args: [[operation]] },
      ...(quiet
        ? []
        : [
            { methode: 'selection', args: [operation.op === 'retirer' ? null : operation.id] },
            { methode: 'voir', args: [EDIT_VIEW, out.format] },
          ]),
    ],
    sortie: quiet ? null : out.file,
    print: (result, image, ms, all) => {
      const applied = all?.[applyIndex] ?? result;
      const base = typeof applied === 'object' && applied !== null ? applied : {};
      const view = quiet
        ? null
        : (result as { diagnostic?: { alertes?: unknown; calage?: unknown } } | null);
      return JSON.stringify({
        ...(image === null ? {} : { image }),
        ...base,
        ...(view === null
          ? {}
          : { vue: { alertes: view.diagnostic?.alertes, calage: view.diagnostic?.calage } }),
        ms,
      });
    },
  };
}

function plan(parsed: Parsed): Plan {
  const command = parsed.words[0] ?? 'aide';
  switch (command) {
    case 'voir': {
      allow(parsed, command, [
        'vue',
        'cible',
        'objet',
        'largeur',
        'lacet',
        'hauteur',
        'temoin',
        ...MOMENT_OPTIONS,
        'calques',
        'pose',
        'selection',
        'taille',
        'sortie',
        'interface',
        'fige',
      ]);
      const id = place(parsed, command);
      const camera = cameraOf(parsed.options);
      const layers = parsed.options.get('calques');
      const pose = parsed.options.get('pose');
      const selection = parsed.options.get('selection');
      const size = parsed.options.get('taille');
      const [width, height] = size === undefined ? [] : numbers(size, 2, '--taille');
      const [poseType, poseRotation] = pose === undefined ? [] : pose.split(':');
      const settings: LayerParams = {
        ...(poseType === undefined ? {} : { poseType }),
        ...(poseRotation === undefined ? {} : { poseRotation: quartersOf(poseRotation, '--pose') }),
      };
      const names =
        layers === undefined ? [...PILOT.layers] : layers === 'aucun' ? [] : list(layers);
      const view: ViewOptions = {
        camera,
        calques:
          selection === undefined || names.includes('selection') ? names : [...names, 'selection'],
        reglages: settings,
        taille:
          width === undefined || height === undefined
            ? PILOT.size
            : { largeur: width, hauteur: height },
        interface: parsed.options.has('interface'),
        fige: parsed.options.has('fige'),
      };
      const out = outputOf(parsed, `voir-${id}-${camera.vue ?? 'jeu'}`);
      return {
        appels: [
          { methode: 'ouvrir', args: [id, momentOf(parsed.options)] },
          { methode: 'selection', args: [selection ?? null] },
          { methode: 'voir', args: [view, out.format] },
        ],
        sortie: out.file,
        print: compact,
      };
    }
    case 'planche': {
      allow(parsed, command, ['cible', 'rayon', ...MOMENT_OPTIONS, 'sortie']);
      const id = place(parsed, command);
      const target = parsed.options.get('cible');
      const radius = parsed.options.get('rayon');
      const [x, y] = target === undefined ? [] : numbers(target, 2, '--cible');
      const options: PlancheOptions = {
        ...(x === undefined || y === undefined ? {} : { cible: { x, y } }),
        ...(radius === undefined ? {} : { rayon: number(radius, '--rayon') }),
      };
      const out = outputOf(parsed, `planche-${id}`);
      return {
        appels: [
          { methode: 'ouvrir', args: [id, momentOf(parsed.options)] },
          { methode: 'planche', args: [options, out.format] },
        ],
        sortie: out.file,
        print: compact,
      };
    }
    case 'objets': {
      allow(parsed, command, ['pres', 'json', ...MOMENT_OPTIONS]);
      const id = place(parsed, command);
      const near = parsed.options.get('pres');
      const [x, y, r] = near === undefined ? [] : numbers(near, 3, '--pres');
      const filter =
        x === undefined || y === undefined || r === undefined ? {} : { pres: { x, y, r } };
      const json = parsed.options.has('json');
      return {
        appels: [
          { methode: 'ouvrir', args: [id, momentOf(parsed.options)] },
          { methode: 'objets', args: [filter] },
        ],
        sortie: null,
        print: (result) => {
          const sheets = result as readonly ObjectSheet[];
          if (json) return JSON.stringify(sheets);
          return [
            `# ${String(sheets.length)} objet(s) dans ${id}: id, type, x,y, rotation, emprise (l x p), couche, remarques, pourquoi`,
            ...sheets.map(sheetLine),
          ].join('\n');
        },
      };
    }
    case 'fiche': {
      allow(parsed, command, MOMENT_OPTIONS);
      const id = place(parsed, command);
      const object = parsed.words[2];
      if (object === undefined) throw new UsageError('fiche: il manque l’identifiant de l’objet');
      return {
        appels: [
          { methode: 'ouvrir', args: [id, momentOf(parsed.options)] },
          { methode: 'selection', args: [object] },
        ],
        sortie: null,
        print: (result) => JSON.stringify(result),
      };
    }
    case 'appliquer': {
      allow(parsed, command, ['lieu']);
      const where = parsed.options.get('lieu');
      return {
        appels: [
          ...(where === undefined ? [] : [{ methode: 'ouvrir', args: [where] }]),
          { methode: 'appliquer', args: [operationsOf(parsed.words.slice(1))] },
        ],
        sortie: null,
        print: compact,
      };
    }
    case 'operations':
      allow(parsed, command, []);
      return {
        appels: [{ methode: 'operations', args: [] }],
        sortie: null,
        print: (result) => JSON.stringify(result),
      };
    case 'reinitialiser':
      allow(parsed, command, []);
      return {
        appels: [{ methode: 'reinitialiser', args: [] }],
        sortie: null,
        print: (result) => {
          const state = result as { operations: number };
          return JSON.stringify({ operations: state.operations });
        },
      };
    case 'temoin': {
      allow(parsed, command, ['temoin', 'geste', 'instant', 'en-main', 'vitesse']);
      const id = place(parsed, command);
      const index = witnessIndex(parsed.options.get('temoin'));
      const [pose, first, second] = parsed.words.slice(2);
      let options: WitnessOptions;
      if (pose === 'range') options = { temoin: index, pose: 'range' };
      else if (pose === 'debout') {
        const [x, y] = numbers(first ?? '', 2, 'temoin debout');
        if (x === undefined || y === undefined) throw new UsageError('temoin debout: x,y attendu');
        options = {
          temoin: index,
          pose: 'debout',
          x,
          y,
          ...(second === undefined ? {} : { cap: number(second, 'cap') }),
          ...gestureOptions(parsed),
          ...carryOptions(parsed),
        };
      } else if (pose === 'assis' || pose === 'couche' || pose === 'a-bord') {
        if (first === undefined) throw new UsageError(`temoin ${pose}: il manque l'objet`);
        options = {
          temoin: index,
          pose,
          objet: first,
          ...(second === undefined ? {} : { place: number(second, 'place') }),
        };
      } else
        throw new UsageError(
          'temoin: pose attendue parmi debout x,y [cap], assis <objet>, couche <objet>, a-bord <vehicule> [place], range',
        );
      return {
        // Le lieu n'est rouvert que s'il a changé: les témoins déjà posés restent.
        appels: [
          { methode: 'ouvrir', args: [id] },
          { methode: 'temoin', args: [options] },
        ],
        sortie: null,
        print: (result) => JSON.stringify(result),
      };
    }
    case 'etat':
      allow(parsed, command, []);
      return { appels: [{ methode: 'etat', args: [] }], sortie: null, print: compact };
    case 'poser': {
      allow(parsed, command, [...EDIT_OPTIONS, ...PLACE_OPTIONS, 'pourquoi', 'quand']);
      const [, id, type] = parsed.words;
      if (id === undefined || type === undefined)
        throw new UsageError('poser: attendu « poser <id> <type> --pourquoi "..." [place] »');
      const why = parsed.options.get('pourquoi');
      if (why === undefined || why.trim().length < 3)
        throw new UsageError(
          'poser: le « pourquoi » est exigé (--pourquoi "pourquoi ici, dans ce sens")',
        );
      const x = optionalNumber(parsed.options, 'x');
      const y = optionalNumber(parsed.options, 'y');
      if ((x === undefined) !== (y === undefined))
        throw new UsageError('poser: --x et --y ensemble');
      const rotation = parsed.options.get('rotation');
      const when = parsed.options.get('quand');
      return editPlan(parsed, {
        op: 'poser',
        id,
        type,
        ...(x === undefined || y === undefined ? {} : { x, y }),
        ...(rotation === undefined ? {} : { rotation: quartersOf(rotation, '--rotation') }),
        pourquoi: why,
        ...(when === undefined ? {} : { quand: when }),
        place: placementOf(parsed.options),
      });
    }
    case 'deplacer': {
      allow(parsed, command, [...EDIT_OPTIONS, ...PLACE_OPTIONS, 'dx', 'dy', 'pourquoi', 'quand']);
      const id = parsed.words[1];
      if (id === undefined) throw new UsageError('deplacer: il manque l’identifiant');
      const placement = placementOf(parsed.options);
      if (placement.sur !== undefined)
        throw new UsageError(
          'deplacer: --sur seulement à la pose (retire puis pose sur le meuble)',
        );
      const fields: Record<string, number> = {};
      for (const name of ['x', 'y', 'dx', 'dy']) {
        const value = optionalNumber(parsed.options, name);
        if (value !== undefined) fields[name] = value;
      }
      const rotation = parsed.options.get('rotation');
      const why = parsed.options.get('pourquoi');
      const when = parsed.options.get('quand');
      return editPlan(parsed, {
        op: 'deplacer',
        id,
        ...fields,
        ...(rotation === undefined ? {} : { rotation: quartersOf(rotation, '--rotation') }),
        ...(why === undefined ? {} : { pourquoi: why }),
        ...(when === undefined ? {} : { quand: when }),
        place: placement,
      });
    }
    case 'tourner': {
      allow(parsed, command, [...EDIT_OPTIONS, 'rotation', 'quarts', 'face-a']);
      const id = parsed.words[1];
      if (id === undefined) throw new UsageError('tourner: il manque l’identifiant');
      const rotation = parsed.options.get('rotation');
      const quarters = optionalNumber(parsed.options, 'quarts');
      const facing = parsed.options.get('face-a');
      return editPlan(parsed, {
        op: 'tourner',
        id,
        ...(rotation === undefined ? {} : { rotation: quartersOf(rotation, '--rotation') }),
        ...(quarters === undefined ? {} : { quarts: quarters }),
        ...(facing === undefined ? {} : { faceA: facing }),
      });
    }
    case 'retirer': {
      allow(parsed, command, EDIT_OPTIONS);
      const id = parsed.words[1];
      if (id === undefined) throw new UsageError('retirer: il manque l’identifiant');
      return editPlan(parsed, { op: 'retirer', id });
    }
    case 'places': {
      allow(parsed, command, [
        'dans',
        'piece',
        'rotation',
        'pour',
        'max',
        'sortie',
        ...MOMENT_OPTIONS,
      ]);
      const type = parsed.words[1];
      const where = parsed.options.get('dans');
      if (type === undefined || where === undefined)
        throw new UsageError('places: attendu « places <type> --dans <intérieur> »');
      const rotation = parsed.options.get('rotation');
      const piece = parsed.options.get('piece');
      const forId = parsed.options.get('pour');
      const max = optionalNumber(parsed.options, 'max');
      const options: PlacesOptions = {
        type,
        ...(rotation === undefined
          ? {}
          : { rotation: rotation === 'toutes' ? 'toutes' : quartersOf(rotation, '--rotation') }),
        ...(piece === undefined ? {} : { piece }),
        ...(forId === undefined ? {} : { pour: forId }),
        ...(max === undefined ? {} : { max }),
      };
      const out = outputOf(parsed, `places-${type}-${where}`);
      return {
        appels: [
          { methode: 'ouvrir', args: [where, momentOf(parsed.options)] },
          { methode: 'places', args: [options, out.format] },
        ],
        sortie: out.file,
        print: compact,
      };
    }
    case 'comparer': {
      allow(parsed, command, ['dans', 'sortie']);
      const where = parsed.options.get('dans');
      const out = outputOf(parsed, 'comparer');
      return {
        appels: [
          ...(where === undefined ? [] : [{ methode: 'ouvrir', args: [where] }]),
          { methode: 'comparer', args: [out.format] },
        ],
        sortie: out.file,
        print: compact,
      };
    }
    case 'annuler':
      allow(parsed, command, []);
      return { appels: [{ methode: 'annuler', args: [] }], sortie: null, print: compact };
    case 'abandonner':
      allow(parsed, command, []);
      return {
        appels: [{ methode: 'reinitialiser', args: [] }],
        sortie: null,
        print: (result) => {
          const state = result as { operations: number };
          return JSON.stringify({ abandonne: true, operations: state.operations });
        },
      };
    case 'enregistrer': {
      allow(parsed, command, ['malgre']);
      const reason = parsed.options.get('malgre');
      return {
        appels: [
          { methode: 'enregistrer', args: [reason === undefined ? {} : { malgre: reason }] },
        ],
        sortie: null,
        print: compact,
        exitCode: (result) =>
          typeof result === 'object' &&
          result !== null &&
          (result as { enregistre?: unknown }).enregistre === true
            ? 0
            : 1,
      };
    }
    default:
      throw new UsageError(`commande inconnue: « ${command} » (pnpm atelier aide)`);
  }
}

// ---------------------------------------------------------------------------------------------
// Session

interface SessionInfo {
  readonly port: number;
  readonly pid: number;
  readonly empreinte: string;
}

function stampOfTools(): string {
  return [SERVER, path.join(HERE, 'pilote.ts')]
    .map((file) => String(Math.round(statSync(file).mtimeMs)))
    .join('-');
}

function readSession(): SessionInfo | null {
  try {
    const data: unknown = JSON.parse(readFileSync(SESSION, 'utf8'));
    if (typeof data !== 'object' || data === null) return null;
    const { port, pid, empreinte } = data as Record<string, unknown>;
    if (typeof port !== 'number' || typeof pid !== 'number' || typeof empreinte !== 'string')
      return null;
    return { port, pid, empreinte };
  } catch {
    return null;
  }
}

function send(port: number, route: string, payload: unknown, timeoutMs: number): Promise<unknown> {
  return new Promise((resolve, reject) => {
    const text = payload === null ? '' : JSON.stringify(payload);
    const request = httpRequest(
      {
        host: '127.0.0.1',
        port,
        path: route,
        method: payload === null ? 'GET' : 'POST',
        headers: { 'content-type': 'application/json', 'content-length': Buffer.byteLength(text) },
        timeout: timeoutMs,
      },
      (response) => {
        const chunks: Buffer[] = [];
        response.on('data', (chunk: Buffer) => chunks.push(chunk));
        response.on('end', () => {
          try {
            resolve(JSON.parse(Buffer.concat(chunks).toString('utf8')));
          } catch (error) {
            reject(error instanceof Error ? error : new Error(String(error)));
          }
        });
      },
    );
    request.on('timeout', () => {
      request.destroy(new Error('délai dépassé'));
    });
    request.on('error', reject);
    request.end(text);
  });
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => {
    setTimeout(resolve, ms);
  });
}

async function ping(session: SessionInfo): Promise<Ping> {
  try {
    const answer = await send(session.port, '/ping', null, PILOT.pingTimeoutMs);
    const { ok, pid } = (answer ?? {}) as { ok?: unknown; pid?: unknown };
    // Un autre programme a pris ce port: la session, elle, n'écoute plus.
    return ok === true && pid === session.pid ? 'oui' : 'refusee';
  } catch (error) {
    return error instanceof Error && 'code' in error && error.code === 'ECONNREFUSED'
      ? 'refusee'
      : 'muette';
  }
}

async function alive(session: SessionInfo): Promise<boolean> {
  return (await ping(session)) === 'oui';
}

function neighbour(session: SessionInfo): Voisine {
  return {
    ping: () => ping(session),
    processusLa: () => {
      try {
        process.kill(session.pid, 0);
        return true;
      } catch (error) {
        return error instanceof Error && 'code' in error && error.code === 'EPERM';
      }
    },
    fichierLa: () => readSession()?.pid === session.pid,
    dormir: sleep,
    maintenant: () => Date.now(),
  };
}

async function stop(): Promise<boolean> {
  const session = readSession();
  if (session === null) return false;
  const other = neighbour(session);
  const was = await attendreVoisine(other).catch(sessionError);
  if (was) {
    await send(session.port, '/arreter', {}, PILOT.pingTimeoutMs).catch(() => undefined);
    await attendreFin(other).catch(sessionError);
  }
  rmSync(SESSION, { force: true });
  return was;
}

function sessionError(error: unknown): never {
  throw new SessionError(error instanceof Error ? error.message : String(error));
}

function serverLog(): string {
  try {
    return readFileSync(path.join(STATE, 'serveur.log'), 'utf8')
      .trim()
      .split('\n')
      .slice(-6)
      .join('\n');
  } catch {
    return '';
  }
}

/** La session vivante de ce worktree, lancée si besoin (ou relancée si l'outil a changé). */
async function ensureSession(): Promise<{ session: SessionInfo; started: boolean }> {
  const stamp = stampOfTools();
  const known = readSession();
  if (known !== null && (await attendreVoisine(neighbour(known)).catch(sessionError))) {
    if (known.empreinte === stamp) return { session: known, started: false };
    await stop();
  } else if (known !== null) rmSync(SESSION, { force: true });

  mkdirSync(STATE, { recursive: true });
  // Un seul lanceur à la fois: deux commandes en même temps ne lancent pas deux sessions.
  let owner = false;
  try {
    closeSync(openSync(LOCK, 'wx'));
    owner = true;
  } catch {
    const age = Date.now() - (existsSync(LOCK) ? statSync(LOCK).mtimeMs : 0);
    if (age > PILOT.startTimeoutMs) {
      rmSync(LOCK, { force: true });
      return ensureSession();
    }
  }
  try {
    if (owner) {
      const log = openSync(path.join(STATE, 'serveur.log'), 'w');
      const child = spawn(process.execPath, [SERVER, '--dossier', STATE, '--empreinte', stamp], {
        cwd: PACKAGE,
        detached: true,
        stdio: ['ignore', log, log],
      });
      child.unref();
      closeSync(log);
    }
    const until = Date.now() + PILOT.startTimeoutMs;
    while (Date.now() < until) {
      const session = readSession();
      if (session !== null && (await alive(session))) return { session, started: true };
      await sleep(150);
    }
    throw new SessionError(
      `la session de l'Atelier ne démarre pas (journal: ${path.join(STATE, 'serveur.log')})\n${serverLog()}`,
    );
  } finally {
    if (owner) rmSync(LOCK, { force: true });
  }
}

// ---------------------------------------------------------------------------------------------
// Catalogue des meubles (outil C2)

const CATALOGUE_OPTIONS = [
  'famille',
  'cherche',
  'types',
  'par',
  'sortie',
  'fiche',
  'index',
  'controle',
  'json',
  'releve',
  'webp',
];

const sayOnce = direUneFois((line) => process.stderr.write(line));

/** Un appel de la page qui rend une image, écrite à `sortie` par la session. */
async function render(
  session: SessionInfo,
  appel: Call,
  sortie: string,
): Promise<{ resultat: unknown; image: string | null }> {
  let answer: unknown;
  try {
    answer = await send(session.port, '/appel', { appels: [appel], sortie }, PILOT.callTimeoutMs);
  } catch (error) {
    throw new SessionError(
      `la session ne répond pas (${error instanceof Error ? error.message : String(error)}); relance après « pnpm atelier arreter »`,
    );
  }
  const reply = answer as {
    ok?: boolean;
    erreur?: string;
    resultat?: unknown;
    image?: string;
    avis?: string | null;
  };
  if (reply.ok !== true) throw new CommandError(reply.erreur ?? 'réponse illisible de la session');
  sayOnce(reply.avis);
  return { resultat: reply.resultat, image: reply.image ?? null };
}

/** Le diagnostic d'une planche (l'image est déjà écrite par la session). */
function diagnosticOf(result: unknown): unknown {
  return typeof result === 'object' && result !== null && 'diagnostic' in result
    ? result.diagnostic
    : result;
}

/**
 * `pnpm atelier catalogue`: l'index et le contrôle se calculent ici (Node, sans session); les
 * planches et les fiches se rendent dans la page, une demande par image.
 */
async function catalogue(parsed: Parsed): Promise<number> {
  const command = parsed.words[0] ?? 'catalogue';
  allow(parsed, command, CATALOGUE_OPTIONS);
  const started = Date.now();
  const mod = await import('./catalogue.ts');
  let entries;
  try {
    entries = mod.entreesCatalogue(mod.lireDonneesCatalogue());
  } catch (error) {
    if (error instanceof mod.ErreurCatalogue) throw new CommandError(error.message);
    throw error;
  }
  const o = parsed.options;
  const types = o.get('types');
  const filtre = {
    ...(o.has('famille') ? { famille: o.get('famille') ?? '' } : {}),
    ...(o.has('cherche') ? { cherche: o.get('cherche') ?? '' } : {}),
    ...(types === undefined ? {} : { types: list(types) }),
  };
  const choose = (): typeof entries => {
    try {
      return mod.filtrer(entries, filtre);
    } catch (error) {
      if (error instanceof mod.ErreurCatalogue) throw new UsageError(error.message);
      throw error;
    }
  };
  const writeText = (file: string, text: string): void => {
    mkdirSync(path.dirname(file), { recursive: true });
    writeFileSync(file, text);
  };

  if (o.has('index')) {
    writeText(mod.INDEX, mod.indexMarkdown(entries));
    process.stdout.write(
      `${JSON.stringify({ index: mod.INDEX, meubles: entries.length, ms: Date.now() - started })}\n`,
    );
    return 0;
  }
  if (o.has('controle') || o.has('releve')) {
    const chosen = choose();
    if (o.has('releve')) {
      const data = mod.lireDonneesCatalogue();
      const before = existsSync(mod.RELEVE) ? readFileSync(mod.RELEVE, 'utf8') : null;
      writeText(mod.RELEVE, mod.remplacerReleve(before, mod.releveMarkdown(entries, data.mesures)));
    }
    const summary = mod.bilan(chosen);
    if (o.has('json'))
      process.stdout.write(
        `${JSON.stringify({
          ...summary,
          ...(o.has('releve') ? { releve: mod.RELEVE } : {}),
          fiches: chosen
            .filter((e) => e.constats.length > 0)
            .map((e) => ({ type: e.type, famille: e.famille, constats: e.constats })),
          ms: Date.now() - started,
        })}\n`,
      );
    else
      process.stdout.write(
        `${mod.texteControle(chosen)}${o.has('releve') ? `\n\nrelevé écrit: ${mod.RELEVE}` : ''}\n`,
      );
    return 0;
  }

  const humain = mod.lireDonneesCatalogue().mesures.humain;
  const one = command === 'fiche' ? parsed.words[1] : o.get('fiche');
  const { session, started: fresh } = await ensureSession();
  if (fresh)
    process.stderr.write(`session de l'Atelier lancée (${String(Date.now() - started)} ms)\n`);
  if (one !== undefined) {
    const entry = entries.find((e) => e.type === one);
    if (entry === undefined)
      throw new UsageError(
        `fiche: meuble inconnu « ${one} » (pnpm atelier catalogue --index les liste)`,
      );
    const asked = o.get('sortie');
    const file =
      asked === undefined
        ? path.join(STATE, 'catalogue', `fiche-${one}.${o.has('webp') ? 'webp' : 'png'}`)
        : path.resolve(CALLER, asked);
    const ext = path.extname(file).toLowerCase();
    if (ext !== '.png' && ext !== '.webp')
      throw new UsageError(`--sortie: une image .png ou .webp, reçu « ${file} »`);
    const t0 = Date.now();
    const done = await render(
      session,
      {
        methode: 'catalogue',
        args: [
          { mode: 'fiche', titre: entry.nom, entrees: [entry], humain },
          ext === '.webp' ? 'webp' : 'png',
        ],
      },
      file,
    );
    const diag = file.replace(/\.(png|webp)$/i, '.json');
    writeText(diag, `${JSON.stringify(diagnosticOf(done.resultat), null, 1)}\n`);
    process.stdout.write(
      `${JSON.stringify({ image: done.image, diagnostic: diag, constats: entry.constats, ms: Date.now() - t0 })}\n`,
    );
    return 0;
  }

  const chosen = choose();
  if (chosen.length === 0) throw new UsageError('catalogue: aucun meuble ne répond à ce filtre');
  const par = o.has('par') ? number(o.get('par') ?? '', '--par') : 12;
  if (!Number.isInteger(par) || par < 1 || par > 24)
    throw new UsageError('--par: un entier de 1 à 24');
  const dir = path.resolve(CALLER, o.get('sortie') ?? path.join(STATE, 'catalogue'));
  const ext = o.has('webp') ? 'webp' : 'png';
  const picked =
    types !== undefined
      ? `meubles choisis (${list(types).join(', ')})`
      : o.has('cherche')
        ? `meubles où figure « ${o.get('cherche') ?? ''} »`
        : null;
  const sheets = mod.planches(chosen, par, picked);
  const out: { image: string | null; diagnostic: string; meubles: number; ms: number }[] = [];
  for (const [index, sheet] of sheets.entries()) {
    const t0 = Date.now();
    const label = picked === null ? (sheet.entrees[0]?.famille ?? 'sans-famille') : 'choix';
    const name = `${String(index + 1).padStart(2, '0')}-${label.replace(/[^a-z0-9-]+/g, '-')}`;
    const file = path.join(dir, `${name}.${ext}`);
    const done = await render(
      session,
      {
        methode: 'catalogue',
        args: [{ mode: 'planche', titre: sheet.titre, entrees: sheet.entrees, humain }, ext],
      },
      file,
    );
    const diag = file.replace(/\.(png|webp)$/i, '.json');
    writeText(diag, `${JSON.stringify(diagnosticOf(done.resultat), null, 1)}\n`);
    out.push({
      image: done.image,
      diagnostic: diag,
      meubles: sheet.entrees.length,
      ms: Date.now() - t0,
    });
  }
  process.stdout.write(
    `${JSON.stringify({ planches: out, meubles: chosen.length, ms: Date.now() - started })}\n`,
  );
  return 0;
}

// ---------------------------------------------------------------------------------------------
// Vues du monde (outil E2): la journée des habitants et le graphe des quêtes. Calculées ici
// (Node, sans session): le code du jeu se lit par les crochets de `analyse/crochets.ts`.

/** Écrit un SVG tel quel, ou le convertit en png ou webp (`rsvg-convert`, puis ImageMagick). */
function ecrireImage(svg: string, file: string): string {
  mkdirSync(path.dirname(file), { recursive: true });
  const ext = path.extname(file).toLowerCase();
  if (ext === '.svg') {
    writeFileSync(file, svg);
    return file;
  }
  const source = file.replace(/\.[a-z]+$/i, '.svg');
  writeFileSync(source, svg);
  const png = ext === '.png' ? file : file.replace(/\.[a-z]+$/i, '.tmp.png');
  const done = spawnSync('rsvg-convert', ['-o', png, source], { encoding: 'utf8' });
  if (done.error !== undefined || done.status !== 0) {
    process.stderr.write(`rsvg-convert indisponible: le SVG est resté en ${source}\n`);
    return source;
  }
  if (ext === '.webp') {
    const conv = spawnSync('convert', [png, '-quality', '82', file], { encoding: 'utf8' });
    rmSync(png, { force: true });
    if (conv.error !== undefined || conv.status !== 0) {
      process.stderr.write(`convert indisponible: le SVG est resté en ${source}\n`);
      return source;
    }
  }
  rmSync(source, { force: true });
  return file;
}

/** Le fichier demandé par `--sortie`, sinon un nom dans `.atelier/images/`. */
function sortieVue(parsed: Parsed, nom: string): string {
  const asked = parsed.options.get('sortie');
  const file =
    asked === undefined ? path.join(STATE, 'images', `${nom}.png`) : path.resolve(CALLER, asked);
  const ext = path.extname(file).toLowerCase();
  if (!['.png', '.webp', '.svg'].includes(ext))
    throw new UsageError(`--sortie: une image .png, .webp ou .svg, reçu « ${file} »`);
  return file;
}

async function chargerLeJeu(): Promise<typeof Donnees> {
  const { installerCrochets } = await import('../analyse/crochets.ts');
  installerCrochets();
  return import('../analyse/donnees.ts');
}

async function journee(parsed: Parsed): Promise<number> {
  allow(parsed, 'journee', [
    'jour',
    'saison',
    'meteo',
    'acte',
    'pas',
    'heures',
    'sortie',
    'json',
    'faits',
  ]);
  const lieu = place(parsed, 'journee');
  const { chargerContenu } = await chargerLeJeu();
  const mod = await import('./journee.ts');
  const o = parsed.options;
  const content = chargerContenu();
  const demande = momentOf(o);
  // Sans --acte: le village au complet (les habitants arrivent par les actes de l'histoire).
  const moment =
    demande.acte === undefined
      ? {
          ...demande,
          acte: mod.acteComplet(content, lieu),
          faits: { ...mod.faitsDArrivee(content, lieu), ...demande.faits },
        }
      : demande;
  const heures =
    o.get('heures') === undefined
      ? [...mod.HEURES_DEFAUT]
      : list(o.get('heures') ?? '').map((h) => number(h, '--heures'));
  const pas = o.has('pas') ? number(o.get('pas') ?? '', '--pas') : mod.PAS_DEFAUT;
  let resultat;
  try {
    resultat = mod.calculerJournee(content, lieu, { moment, pas, heures });
  } catch (error) {
    if (error instanceof Error && error.name === 'AtelierError')
      throw new CommandError(error.message);
    throw error;
  }
  const image = ecrireImage(
    mod.svgJournee(content, resultat),
    sortieVue(parsed, `journee-${lieu}-j${String(resultat.jour)}`),
  );
  if (o.has('json')) process.stdout.write(mod.jsonJournee(resultat).replace(/\n$/, `\n`));
  else process.stdout.write(`${mod.texteJournee(resultat)}\nimage: ${image}\n`);
  if (o.has('json')) process.stderr.write(`image: ${image}\n`);
  return 0;
}

async function graphe(parsed: Parsed): Promise<number> {
  allow(parsed, 'graphe', ['sortie', 'json', 'markdown']);
  const [, sorte, lieu, suite] = parsed.words;
  if (sorte !== 'quetes' || lieu === undefined)
    throw new UsageError(
      'graphe: pnpm atelier graphe quetes <lieu> [suite] [--sortie img] [--json] [--markdown]',
    );
  const donnees = await chargerLeJeu();
  const mod = await import('./graphe.ts');
  let g;
  try {
    g = mod.construireGraphe(
      donnees.chargerContenu(),
      lieu,
      donnees.chargerReglages().horizon.jours,
    );
  } catch (error) {
    if (error instanceof mod.ErreurGraphe) throw new CommandError(error.message);
    throw error;
  }
  const o = parsed.options;
  if (o.has('markdown')) {
    const file = path.join(
      PACKAGE,
      '..',
      '..',
      'docs',
      'jeux',
      'jeu-1',
      'refonte',
      `graphe-quetes-${lieu}.md`,
    );
    writeFileSync(file, mod.markdownGraphe(g));
    process.stderr.write(`écrit: ${path.resolve(file)}\n`);
  }
  let image: string | null = null;
  if (o.has('sortie') || !o.has('json')) {
    try {
      image = ecrireImage(
        suite === undefined ? mod.svgSuites(g) : mod.svgEtapes(g, suite),
        sortieVue(parsed, `graphe-quetes-${lieu}${suite === undefined ? '' : `-${suite}`}`),
      );
    } catch (error) {
      if (error instanceof mod.ErreurGraphe) throw new CommandError(error.message);
      throw error;
    }
  }
  if (o.has('json')) process.stdout.write(mod.jsonGraphe(g));
  else process.stdout.write(`${mod.texteGraphe(g)}\nimage: ${image ?? ''}\n`);
  return 0;
}

/**
 * Une opération du dehors que `enregistrer` ne saurait pas écrire (une ressource, un verrou, un
 * arbre qu'on tourne) est refusée tout de suite: défaite dans la session, dite à l'auteur.
 */
async function refuserDehors(
  geste: string,
  session: SessionInfo,
  todo: Plan,
  resultats: readonly unknown[],
): Promise<void> {
  const rang = todo.appels.findIndex((appel) => appel.methode === 'appliquer');
  const rapport = resultats[rang] as Partial<ApplyReport> | null | undefined;
  const op = rapport?.appliquees?.at(-1);
  if (op === undefined || op.op === 'poser') return;
  const [racine, lieu, fichier] = op.fichier.split('/');
  if (racine !== 'lieux' || lieu === undefined || fichier !== 'carte.json') return;
  const { nonEnregistrable } = await import('./enregistrement.ts');
  const { dossierPlan, lirePlan } = await import('../lieu/source.ts');
  const refus = nonEnregistrable(op, lirePlan(dossierPlan(lieu)));
  if (refus === null) return;
  const appeler = async (methode: string): Promise<unknown> => {
    const demande = { appels: [{ methode, args: [] }], sortie: null };
    const reponse = (await send(session.port, '/appel', demande, PILOT.callTimeoutMs)) as {
      ok?: boolean;
      erreur?: string;
      resultat?: unknown;
    };
    if (reponse.ok !== true) throw new CommandError(reponse.erreur ?? 'réponse illisible');
    return reponse.resultat;
  };
  // Un meuble posé pendant la session n'est pas encore au plan.
  const enAttente = (await appeler('operations')) as readonly SourceOperation[];
  if (enAttente.some((o) => o.op === 'poser' && o.objet.id === op.id)) return;
  await appeler('annuler');
  throw new CommandError(`${geste} refusé, rien n'est gardé: ${refus}`);
}

async function main(): Promise<number> {
  const parsed = parse(process.argv.slice(2));
  const command = parsed.words[0] ?? 'aide';
  if (command === 'aide' || command === '--help' || command === '-h') {
    process.stdout.write(HELP);
    return 0;
  }
  if (command === 'arreter') {
    const was = await stop();
    process.stdout.write(`${JSON.stringify({ arretee: was })}\n`);
    return 0;
  }
  if (command === 'page') {
    allow(parsed, command, []);
    const { session } = await ensureSession();
    const ping = (await send(session.port, '/ping', null, PILOT.pingTimeoutMs)) as {
      page?: unknown;
    };
    const where = parsed.words[1];
    const query = where === undefined ? '' : `?lieu=${encodeURIComponent(where)}`;
    process.stdout.write(`${typeof ping.page === 'string' ? ping.page : ''}${query}\n`);
    return 0;
  }
  if (command === 'journee') return journee(parsed);
  if (command === 'graphe') return graphe(parsed);
  if (command === 'catalogue' || (command === 'fiche' && parsed.words.length === 2))
    return catalogue(parsed);
  const todo = plan(parsed);
  const started = Date.now();
  const { session, started: fresh } = await ensureSession();
  let answer: unknown;
  try {
    answer = await send(
      session.port,
      '/appel',
      { appels: todo.appels, sortie: todo.sortie },
      PILOT.callTimeoutMs,
    );
  } catch (error) {
    throw new SessionError(
      `la session ne répond pas (${error instanceof Error ? error.message : String(error)}); relance après « pnpm atelier arreter »`,
    );
  }
  const reply = answer as {
    ok?: boolean;
    erreur?: string;
    resultat?: unknown;
    resultats?: unknown[];
    image?: string | null;
    avis?: string | null;
  };
  if (reply.ok !== true) throw new CommandError(reply.erreur ?? 'réponse illisible de la session');
  sayOnce(reply.avis);
  await refuserDehors(command, session, todo, reply.resultats ?? [reply.resultat]);
  const ms = Date.now() - started;
  process.stdout.write(`${todo.print(reply.resultat, reply.image ?? null, ms, reply.resultats)}\n`);
  if (fresh)
    process.stderr.write(`session de l'Atelier lancée (${String(ms)} ms, démarrage compris)\n`);
  return todo.exitCode?.(reply.resultat) ?? 0;
}

main().then(
  (code) => {
    process.exitCode = code;
  },
  (error: unknown) => {
    const message = error instanceof Error ? error.message : String(error);
    process.stderr.write(`atelier: ${message}\n`);
    process.exitCode = error instanceof UsageError ? 2 : error instanceof CommandError ? 1 : 3;
  },
);
