/**
 * Lots de chargement par lieu (ADR 0029): un lieu qui a un `donnees-src/lieux/<lieu>/lot.json` sort
 * du démarrage du jeu. Ses fiches et ses portraits vivent dans deux lots à lui, `fiches-<lieu>` et
 * `portraits-<lieu>`, chargés quand on y va (`src/donnees/lieux-a-la-demande.ts`). Un lieu sans
 * `lot.json` (Aubrune, les lieux d'essai) reste au démarrage. Le module partage les fichiers entre
 * les lots et n'en connaît aucun par son nom: ajouter un lieu ne touche ni à lui ni au moteur.
 *
 * Modules fournis au jeu (types: `src/donnees/modules-lots.d.ts`):
 *   virtual:lots/fiches              fiches du démarrage, par chemin depuis la racine du paquet
 *   virtual:lots/portraits           portraits du démarrage (texte SVG)
 *   virtual:lots/lieux               pour chaque lieu à lots, de quoi charger ses deux lots
 *   virtual:lots/fiches-<lieu>, virtual:lots/portraits-<lieu>
 *   virtual:lots/entiers             pour les outils seulement: plans et cartes entiers (`lieu/entiers.ts`)
 */
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import * as v from 'valibot';
import type { Plugin } from 'vite';
import { entiersDuPaquet, toucheLesEntiers } from './lieu/entiers.ts';

const PREFIX = 'virtual:lots/';
/** Nom interne du module des textes entiers: l'Atelier le fait relire quand le disque change. */
export const STUDIO_MODULE = `\0${PREFIX}entiers`;
const PORTRAITS = '/assets/commun/interface/portraits';
const PROPS = '/donnees/commun/meubles';
const RESOURCES = '/donnees/commun/ressources';
const drawing = (id: string): string => `${PORTRAITS}/${id}.svg`;

const Id = v.pipe(v.string(), v.regex(/^[a-z0-9]+(-[a-z0-9]+)*$/));

/** `lot.json` d'un lieu: ce qui, hors de son dossier, ne sert qu'à lui. */
const LotSchema = v.strictObject({
  schema: v.literal(1),
  /** Séries de meubles (`series` de `commun/meubles/*.json`) propres au lieu. */
  series: v.array(Id),
  /** Portraits des personnages qu'on ne rencontre que là. */
  portraits: v.array(Id),
  /** Ressources à récolter (`commun/ressources/<id>.json`) qui ne se trouvent que là. */
  ressources: v.exactOptional(v.array(Id)),
  pourquoi: v.string(),
});

export interface PlaceLot {
  readonly place: string;
  /** Fiches communes propres au lieu (meubles, ressources), en chemins depuis la racine du paquet. */
  readonly props: readonly string[];
  /** Ressources à récolter du lot, par identifiant: en jeu, une faute nomme le lot qui les réserve. */
  readonly ressources: readonly string[];
  readonly portraits: readonly string[];
}

function readJson(file: string): unknown {
  return JSON.parse(readFileSync(file, 'utf8')) as unknown;
}

/** Le JSON cite-t-il cette ressource (brique `harvest` d'un meuble, `resource` d'un objet de carte) ? */
function citesResource(node: unknown, id: string): boolean {
  if (typeof node !== 'object' || node === null) return false;
  return Object.entries(node).some(
    ([key, value]) => (key === 'resource' && value === id) || citesResource(value, id),
  );
}

/**
 * Le JSON cite-t-il l'un de ces meubles: posé, vendu, offert, fabriqué ? Un champ `type` n'en nomme
 * un que sur un objet de carte ou un meuble (ailleurs: une condition, un événement); `id` jamais.
 */
function citesProp(node: unknown, props: ReadonlySet<string>): string | null {
  if (typeof node === 'string') return props.has(node) ? node : null;
  if (typeof node !== 'object' || node === null) return null;
  const object = node as Readonly<Record<string, unknown>>;
  const placed = 'id' in object || ('x' in object && 'y' in object);
  for (const [key, value] of Object.entries(object)) {
    if (!Array.isArray(node) && (key === 'id' || (key === 'type' && !placed))) continue;
    const found = citesProp(value, props);
    if (found !== null) return found;
  }
  return null;
}

/**
 * Une ressource réservée n'est pas au démarrage: citée hors du lot, par son nom ou par un meuble
 * réservé qui la donne, elle arrêterait le jeu livré.
 */
function checkReserved(root: string, lots: readonly PlaceLot[], tell: Tell): void {
  const claims = lots.flatMap((lot) =>
    lot.ressources.map((id) => ({
      id,
      lot,
      /** Meubles réservés qui la donnent. */
      givers: new Set(
        lot.props
          .filter((file) => file.startsWith(`${PROPS}/`))
          .filter((file) => citesResource(readJson(path.join(root, file)), id))
          .map((file) => path.basename(file, '.json')),
      ),
    })),
  );
  if (claims.length === 0) return;
  const data = path.join(root, 'donnees');
  const files = ['commun', 'lieux'].flatMap((folder) =>
    !existsSync(path.join(data, folder))
      ? []
      : readdirSync(path.join(data, folder), { recursive: true, encoding: 'utf8' })
          .filter((file) => file.endsWith('.json'))
          .map((file) => `/donnees/${folder}/${file.split(path.sep).join('/')}`),
  );
  for (const file of files.sort()) {
    const text = readFileSync(path.join(root, file), 'utf8');
    for (const { id, lot, givers } of claims) {
      if (file.startsWith(`/donnees/lieux/${lot.place}/`) || lot.props.includes(file)) continue;
      const names = [id, ...givers].some((name) => text.includes(`"${name}"`));
      if (!names) continue;
      const data = JSON.parse(text) as unknown;
      const giver = citesProp(data, givers);
      if (giver === null && !citesResource(data, id)) continue;
      tell(
        `donnees-src/lieux/${lot.place}/lot.json: ressource « ${id} » réservée au lot de ${lot.place}, mais citée par ${file.slice(1)}${giver === null ? '' : ` (meuble « ${giver} »)`}`,
        lot.place,
        id,
      );
    }
  }
}

/** Reçoit une ressource mal réservée: la faute, le lieu du lot et la ressource. */
type Tell = (fault: string, place: string, id: string) => void;
const refuse: Tell = (fault) => {
  throw new Error(fault);
};

/** Les lots déclarés dans ce paquet, dans l'ordre des lieux. Lève si une déclaration est fausse. */
export function readLots(root: string): PlaceLot[] {
  return lotsOf(root, refuse);
}

/**
 * Les mêmes pour un serveur (Atelier, `pnpm dev`): une ressource mal réservée reste au démarrage, et
 * sa faute se lit dans la page au lieu de la fermer. Seule la fabrication du jeu la refuse.
 */
function lotsToWorkOn(root: string): { readonly lots: PlaceLot[]; readonly faults: string[] } {
  const faults: string[] = [];
  const wrong = new Set<string>();
  const lots = lotsOf(root, (fault, place, id) => {
    faults.push(fault);
    wrong.add(`${place} ${id}`);
  });
  const kept = lots.map((lot) => {
    const out = lot.ressources.filter((id) => wrong.has(`${lot.place} ${id}`));
    const sheets = new Set(out.map((id) => `${RESOURCES}/${id}.json`));
    return {
      ...lot,
      props: lot.props.filter((file) => !sheets.has(file)),
      ressources: lot.ressources.filter((id) => !out.includes(id)),
    };
  });
  return { lots: kept, faults };
}

function lotsOf(root: string, tell: Tell): PlaceLot[] {
  const base = path.join(root, 'donnees-src', 'lieux');
  if (!existsSync(base)) return [];
  const seriesOf = new Map<string, string[]>();
  const props = path.join(root, PROPS);
  for (const name of existsSync(props) ? readdirSync(props).sort() : []) {
    if (!name.endsWith('.json')) continue;
    const { series } = readJson(path.join(props, name)) as { series?: unknown };
    if (typeof series === 'string')
      seriesOf.set(series, [...(seriesOf.get(series) ?? []), `${PROPS}/${name}`]);
  }
  const lots: PlaceLot[] = [];
  const owners = new Map<string, string>();
  for (const place of readdirSync(base).sort()) {
    const file = path.join(base, place, 'lot.json');
    if (!existsSync(file)) continue;
    const read = v.safeParse(LotSchema, readJson(file));
    if (!read.success)
      throw new Error(`${file}: ${read.issues.map((issue) => issue.message).join('; ')}`);
    const { series, portraits, ressources = [] } = read.output;
    for (const claim of [
      ...series.map((id) => `série « ${id} »`),
      ...portraits.map((id) => `portrait « ${id} »`),
      ...ressources.map((id) => `ressource « ${id} »`),
    ]) {
      const other = owners.get(claim);
      if (other !== undefined) throw new Error(`${file}: ${claim} déjà dans le lot de ${other}`);
      owners.set(claim, place);
    }
    for (const id of series)
      if (!seriesOf.has(id))
        throw new Error(`${file}: série « ${id} » d'aucun meuble de ${PROPS.slice(1)}/`);
    for (const id of portraits)
      if (!existsSync(path.join(root, drawing(id))))
        throw new Error(`${file}: portrait « ${id} » sans dessin (${drawing(id).slice(1)})`);
    const sheets = ressources.map((id) => `${RESOURCES}/${id}.json`);
    for (const [i, sheet] of sheets.entries())
      if (!existsSync(path.join(root, sheet)))
        tell(
          `${file}: ressource « ${ressources[i] ?? ''} » sans fiche (${sheet.slice(1)})`,
          place,
          ressources[i] ?? '',
        );
    lots.push({
      place,
      props: [...series.flatMap((id) => seriesOf.get(id) ?? []), ...sheets],
      ressources,
      portraits,
    });
  }
  checkReserved(root, lots, tell);
  return lots;
}

/** Sources d'un lieu à lots qui ne sont pas des fiches: le plan se fabrique, `lot.json` reste ici. */
const NOT_SHEETS = /^(plan\/|lot\.json$)/;

/**
 * Lieu monté à moitié: les fiches absentes de `donnees/lieux/<lieu>/`, alors que ce dossier existe.
 * Vide: le lieu n'est pas monté du tout, ou il l'est en entier. Un poids relevé sur un lieu
 * incomplet est trop faible, et rien d'autre ne le montrerait.
 */
export function missingSheets(root: string, place: string): string[] {
  const { mounted, sources } = sheetsOf(root, place);
  if (!existsSync(mounted)) return [];
  const sheets = sources.flatMap((file) => {
    // Une pièce du plan se fabrique sous le même nom.
    if (file.startsWith('plan/interieurs/')) return [file.slice('plan/'.length)];
    return NOT_SHEETS.test(file) ? [] : [mountedName(file)];
  });
  return [
    ...new Set(sources.length === 0 ? [] : [...sheets, 'lieu.json', 'plan.json', 'carte.json']),
  ]
    .filter((file) => !existsSync(path.join(mounted, file)))
    .sort();
}

/** Fiches montées dont la source a changé depuis: leur ancien poids serait compté sans rien dire. */
export function staleSheets(root: string, place: string): string[] {
  const { mounted, source, sources } = sheetsOf(root, place);
  // Le contenu, pas la mise en forme: la foule est contrôlée et réécrite par `pnpm lieu`.
  const read = (file: string): string => JSON.stringify(readJson(file));
  return sources
    .filter((file) => !NOT_SHEETS.test(file))
    .filter((file) => {
      const copy = path.join(mounted, mountedName(file));
      return existsSync(copy) && read(copy) !== read(path.join(source, file));
    })
    .map(mountedName)
    .sort();
}

const mountedName = (file: string): string => (file === 'lieu-du-jeu.json' ? 'lieu.json' : file);

/** Le dossier monté d'un lieu, celui de ses sources, et les fichiers de celui-ci. */
function sheetsOf(
  root: string,
  place: string,
): { readonly mounted: string; readonly source: string; readonly sources: readonly string[] } {
  const source = path.join(root, 'donnees-src', 'lieux', place);
  const sources = !existsSync(source)
    ? []
    : readdirSync(source, { recursive: true, withFileTypes: true })
        .filter((entry) => entry.isFile() && entry.name.endsWith('.json'))
        .map((entry) =>
          path.relative(source, path.join(entry.parentPath, entry.name)).split(path.sep).join('/'),
        );
  return { mounted: path.join(root, 'donnees', 'lieux', place), source, sources };
}

const glob = (patterns: readonly string[], options: string): string =>
  `import.meta.glob(${JSON.stringify(patterns)}, { eager: true, import: 'default'${options} })`;
const filesGlob = (patterns: readonly string[]): string =>
  `export default ${glob(patterns, '')};\n`;
const drawingsGlob = (patterns: readonly string[]): string =>
  `export default ${glob(patterns, ", query: '?raw'")};\n`;

/** La fiche `lieu.json` reste au démarrage: le quai doit savoir si le lieu existe et s'il est ouvert. */
const cardOf = (place: string): string => `/donnees/lieux/${place}/lieu.json`;

/** Le code d'un module `virtual:lots/<name>`, `null` si ce nom n'existe pas. */
function moduleCode(name: string, lots: readonly PlaceLot[]): string | null {
  if (name === 'fiches') {
    const apart = lots.flatMap((lot) => [
      `!/donnees/lieux/${lot.place}/**`,
      ...lot.props.map((file) => `!${file}`),
    ]);
    const cards = lots.map((lot) => cardOf(lot.place));
    return `export default { ...${glob(['/donnees/**/*.json', ...apart], '')}, ...${
      cards.length === 0 ? '{}' : glob(cards, '')
    } };\n`;
  }
  if (name === 'portraits')
    return drawingsGlob([
      drawing('*'),
      ...lots.flatMap((lot) => lot.portraits.map((id) => `!${drawing(id)}`)),
    ]);
  if (name === 'lieux') {
    const entries = lots.map(({ place, ressources }) => {
      const load = (kind: string): string =>
        `() => import(${JSON.stringify(`${PREFIX}${kind}-${place}`)}).then((m) => m.default)`;
      return `${JSON.stringify(place)}: { files: ${load('fiches')}, portraits: ${load('portraits')}, reserved: ${JSON.stringify(ressources)} }`;
    });
    return `export default { ${entries.join(', ')} };\n`;
  }
  for (const lot of lots) {
    if (name === `fiches-${lot.place}`)
      return filesGlob([
        `/donnees/lieux/${lot.place}/**/*.json`,
        `!${cardOf(lot.place)}`,
        ...lot.props,
      ]);
    if (name === `portraits-${lot.place}`)
      return lot.portraits.length === 0
        ? 'export default {};\n'
        : drawingsGlob(lot.portraits.map(drawing));
  }
  return null;
}

/** Ce qui cloche dans les `lot.json`, pour le dire dans la page de l'Atelier. */
function faultsOf(root: string): string[] {
  try {
    return lotsToWorkOn(root).faults;
  } catch (error) {
    return [error instanceof Error ? error.message : String(error)];
  }
}

/** Le greffon de Vite et de Vitest qui fournit les modules `virtual:lots/...`. */
export function placeLots(): Plugin {
  let root = '';
  let building = false;
  return {
    name: 'lpl-lots-lieux',
    configResolved(config) {
      root = config.root;
      building = config.command === 'build';
    },
    // Page ouverte (`pnpm dev`): le module des textes entiers se relit dès que le disque change, et la
    // page se recharge. L'Atelier, lui, recharge la sienne entre deux commandes.
    configureServer(server) {
      server.watcher.on('all', (_event, file) => {
        if (!toucheLesEntiers(path.relative(root, file))) return;
        const { moduleGraph, hot } = server.environments.client;
        const module = moduleGraph.getModuleById(STUDIO_MODULE);
        if (module === undefined) return;
        moduleGraph.invalidateModule(module);
        if (server.config.server.hmr !== false) hot.send({ type: 'full-reload' });
      });
    },
    resolveId(id) {
      return id.startsWith(PREFIX) ? `\0${id}` : null;
    },
    load(id) {
      if (!id.startsWith(`\0${PREFIX}`)) return null;
      if (id === STUDIO_MODULE)
        return `export default ${JSON.stringify({ ...entiersDuPaquet(root), fautes: faultsOf(root) })};\n`;
      return moduleCode(
        id.slice(PREFIX.length + 1),
        building ? readLots(root) : lotsToWorkOn(root).lots,
      );
    },
  };
}
