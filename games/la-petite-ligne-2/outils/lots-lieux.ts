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
import { existsSync, readdirSync } from 'node:fs';
import path from 'node:path';
import * as v from 'valibot';
import type { Plugin } from 'vite';
import {
  citationsDe,
  direOu,
  direQuoiFaire,
  fauteDeReclame,
  fichesDeLot,
  IdDeLot as Id,
  lireJson as readJson,
  meublesParSerie,
  modelesCites,
  reservesDuPaquet,
  sourcesHorsPlan,
} from './lieu/citations.ts';
import { entiersDuPaquet, toucheLesEntiers } from './lieu/entiers.ts';

const PREFIX = 'virtual:lots/';
/** Nom interne du module des textes entiers: l'Atelier le fait relire quand le disque change. */
export const STUDIO_MODULE = `\0${PREFIX}entiers`;
const PORTRAITS = '/assets/commun/interface/portraits';
const PROPS = '/donnees/commun/meubles';
const RESOURCES = '/donnees/commun/ressources';
const DECORS = '/assets/commun/decors';
const drawing = (id: string): string => `${PORTRAITS}/${id}.svg`;

/** `lot.json` d'un lieu: ce qui, hors de son dossier, ne sert qu'à lui. */
const LotSchema = v.strictObject({
  schema: v.literal(1),
  /** Séries de meubles (`series` de `commun/meubles/*.json`) propres au lieu. */
  series: v.array(Id),
  /** Portraits des personnages qu'on ne rencontre que là. */
  portraits: v.array(Id),
  /** Ressources à récolter (`commun/ressources/<id>.json`) qui ne se trouvent que là. */
  ressources: v.exactOptional(v.array(Id)),
  /** Fichiers de modèles (`assets/commun/decors/<nom>.glb`) dont aucun autre lieu ne se sert. */
  decors: v.exactOptional(v.array(v.pipe(v.string(), v.regex(/^[a-z0-9]+(-[a-z0-9]+)*\.glb$/)))),
  pourquoi: v.string(),
});

export interface PlaceLot {
  readonly place: string;
  /** Fiches communes propres au lieu (meubles, ressources), en chemins depuis la racine du paquet. */
  readonly props: readonly string[];
  /** Ressources à récolter du lot, par identifiant: en jeu, une faute nomme le lot qui les réserve. */
  readonly ressources: readonly string[];
  readonly portraits: readonly string[];
  /** Fichiers GLB lus à l'arrivée, avec les fiches. */
  readonly decors: readonly string[];
}

/**
 * Un meuble ou une ressource réservés ne sont pas au démarrage: cités hors du lot, ils arrêteraient
 * le jeu livré. Une ressource l'est aussi par un meuble réservé qui la donne. La règle qui dit
 * qu'un JSON les cite est celle du contrôle des lieux (`lieu/citations.ts`).
 */
function checkReserved(root: string, lots: readonly PlaceLot[], tell: Tell): void {
  const reserved = reservesDuPaquet(root);
  const models = modelsOf(root, lots);
  if (reserved.meuble.size === 0 && reserved.ressource.size === 0 && models.size === 0) return;
  /** Les ressources réservées que donne chaque meuble réservé. */
  const given = new Map(
    [...reserved.meuble.keys()].map((prop) => {
      const sheet = readJson(path.join(root, PROPS, `${prop}.json`));
      const resources = citationsDe(sheet, reserved).filter((c) => c.genre === 'ressource');
      return [prop, new Set(resources.map((c) => c.id))];
    }),
  );
  const data = path.join(root, 'donnees');
  const files = ['commun', 'lieux'].flatMap((folder) =>
    !existsSync(path.join(data, folder))
      ? []
      : readdirSync(path.join(data, folder), { recursive: true, encoding: 'utf8' })
          .filter((file) => file.endsWith('.json'))
          .map((file) => `/donnees/${folder}/${file.split(path.sep).join('/')}`),
  );
  // Un lieu à lots fermé n'est pas monté: ses quêtes et ses commerces se lisent dans ses sources.
  for (const { place } of lots)
    for (const file of sourcesHorsPlan(root, place))
      files.push(`/donnees-src/lieux/${place}/${file}`);
  for (const file of files.sort()) {
    const ours = (lot: PlaceLot): boolean =>
      file.startsWith(`/donnees/lieux/${lot.place}/`) ||
      file.startsWith(`/donnees-src/lieux/${lot.place}/`) ||
      lot.props.includes(file);
    const json = readJson(path.join(root, file));
    for (const { modele, lieu, chemin } of modelesCites(json, models)) {
      const lot = lots.find(({ place }) => place === lieu);
      if (lot === undefined || ours(lot)) continue;
      tell(
        `donnees-src/lieux/${lieu}/lot.json: modèle « ${modele} » lu à l'arrivée à ${lieu} seulement, mais cité par ${file.slice(1)}, en « ${chemin} ». À faire: citer un autre modèle, ou ranger celui-ci dans un fichier commun à plusieurs lieux (assets-src/decors/README.md)`,
        file,
      );
    }
    const citations = citationsDe(json, reserved);
    if (citations.length === 0) continue;
    for (const lot of lots) {
      if (ours(lot)) continue;
      const head = `donnees-src/lieux/${lot.place}/lot.json:`;
      const cited = citations.filter((c) => c.lieu === lot.place);
      const props = cited.filter((c) => c.genre === 'meuble');
      for (const id of lot.ressources) {
        const giver = props.find((c) => given.get(c.id)?.has(id) === true);
        const citation = giver ?? cited.find((c) => c.genre === 'ressource' && c.id === id);
        if (citation === undefined) continue;
        tell(
          `${head} ressource « ${id} » réservée au lot de ${lot.place}, mais citée par ${file.slice(1)}${giver === undefined ? '' : ` (meuble « ${giver.id} »)`}${direOu(citation)}. ${direQuoiFaire(citation)}`,
          `${RESOURCES}/${id}.json`,
        );
      }
      for (const prop of new Set(props.map((c) => c.id))) {
        const citation = props.find((c) => c.id === prop);
        if (citation === undefined) continue;
        tell(
          `${head} meuble « ${prop} » réservé au lot de ${lot.place}, mais cité par ${file.slice(1)}${direOu(citation)}. ${direQuoiFaire(citation)}`,
          `${PROPS}/${prop}.json`,
        );
      }
    }
  }
}

/** Les modèles des fichiers que réservent les lots, et leur lieu. */
function modelsOf(root: string, lots: readonly PlaceLot[]): ReadonlyMap<string, string> {
  const owner = new Map(lots.flatMap(({ place, decors }) => decors.map((file) => [file, place])));
  if (owner.size === 0) return new Map();
  const { models } = readJson(path.join(root, DECORS, 'decors.json')) as {
    models: Readonly<Record<string, { file: string }>>;
  };
  return new Map(
    Object.entries(models).flatMap(([id, { file }]): [string, string][] => {
      const place = owner.get(file);
      return place === undefined ? [] : [[id, place]];
    }),
  );
}

/** Reçoit une fiche mal réservée: la faute et le chemin de la fiche. */
type Tell = (fault: string, sheet: string) => void;
const refuse: Tell = (fault) => {
  throw new Error(fault);
};

/** Les lots déclarés dans ce paquet, dans l'ordre des lieux. Lève si une déclaration est fausse. */
export function readLots(root: string): PlaceLot[] {
  return lotsOf(root, refuse);
}

/**
 * Les mêmes pour un serveur (Atelier, `pnpm dev`): une fiche mal réservée reste au démarrage, et
 * sa faute se lit dans la page au lieu de la fermer. Seule la fabrication du jeu la refuse.
 */
function lotsToWorkOn(root: string): { readonly lots: PlaceLot[]; readonly faults: string[] } {
  const faults: string[] = [];
  const wrong = new Set<string>();
  const lots = lotsOf(root, (fault, sheet) => {
    faults.push(fault);
    wrong.add(sheet);
  });
  const kept = lots.map((lot) => ({
    ...lot,
    props: lot.props.filter((file) => !wrong.has(file)),
    ressources: lot.ressources.filter((id) => !wrong.has(`${RESOURCES}/${id}.json`)),
  }));
  return { lots: kept, faults };
}

function lotsOf(root: string, tell: Tell): PlaceLot[] {
  const cards = fichesDeLot(root);
  if (cards.length === 0) return [];
  const seriesOf = meublesParSerie(root);
  const lots: PlaceLot[] = [];
  const owners = new Map<string, string>();
  for (const card of cards) {
    const { lieu: place, fichier: file } = card;
    const read = v.safeParse(LotSchema, readJson(file));
    if (!read.success)
      throw new Error(
        `${file}: ${read.issues.map((issue) => `« ${v.getDotPath(issue) ?? 'la fiche'} »: ${issue.message}`).join('; ')}`,
      );
    const { series, portraits, ressources = [], decors = [] } = read.output;
    const claims = [
      ...series.map((id) => `série « ${id} »`),
      ...portraits.map((id) => `portrait « ${id} »`),
      ...ressources.map((id) => `ressource « ${id} »`),
      ...decors.map((nom) => `décor « ${nom} »`),
    ];
    const fault = fauteDeReclame(card, claims, series, owners, seriesOf);
    if (fault !== null) throw new Error(fault);
    for (const id of portraits)
      if (!existsSync(path.join(root, drawing(id))))
        throw new Error(`${file}: portrait « ${id} » sans dessin (${drawing(id).slice(1)})`);
    for (const nom of decors)
      if (!existsSync(path.join(root, DECORS, nom)))
        throw new Error(`${file}: décor « ${nom} » absent de ${DECORS.slice(1)}`);
    const sheets = ressources.map((id) => `${RESOURCES}/${id}.json`);
    for (const [i, sheet] of sheets.entries())
      if (!existsSync(path.join(root, sheet)))
        tell(`${file}: ressource « ${ressources[i] ?? ''} » sans fiche (${sheet.slice(1)})`, sheet);
    lots.push({
      place,
      props: [
        ...series.flatMap((id) => (seriesOf.get(id) ?? []).map((prop) => `${PROPS}/${prop}.json`)),
        ...sheets,
      ],
      ressources,
      portraits,
      decors,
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
    const entries = lots.map(({ place, ressources, decors }) => {
      const load = (kind: string): string =>
        `() => import(${JSON.stringify(`${PREFIX}${kind}-${place}`)}).then((m) => m.default)`;
      return `${JSON.stringify(place)}: { files: ${load('fiches')}, portraits: ${load('portraits')}, reserved: ${JSON.stringify(ressources)}, decors: ${JSON.stringify(decors)} }`;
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
