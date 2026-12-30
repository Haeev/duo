/**
 * Ce qui est réservé au lot d'un lieu (`donnees-src/lieux/<lieu>/lot.json`): des séries de meubles et
 * des ressources à récolter, qui ne se chargent qu'à l'arrivée là-bas. Cités ailleurs, ils
 * arrêteraient le jeu livré, alors que les outils, qui lisent toutes les fiches, ne verraient rien.
 * UNE lecture pour dire qu'un JSON les cite, commune au contrôle d'un lieu (`reserves.ts`), à la
 * fabrication du jeu (`outils/lots-lieux.ts`) et aux essais.
 */
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import * as v from 'valibot';

export const IdDeLot = v.pipe(v.string(), v.regex(/^[a-z0-9]+(-[a-z0-9]+)*$/));

const MEUBLES = 'donnees/commun/meubles';

/** Lit un JSON; illisible, l'erreur nomme le fichier. */
export function lireJson(fichier: string): unknown {
  const texte = readFileSync(fichier, 'utf8');
  try {
    return JSON.parse(texte) as unknown;
  } catch (error) {
    const raison = error instanceof Error ? error.message : String(error);
    throw new Error(`${fichier.split(path.sep).join('/')}: JSON illisible (${raison})`, {
      cause: error,
    });
  }
}

export type Genre = 'meuble' | 'ressource';

/** Par genre, le lieu dont le lot réserve chaque identifiant. */
export type Reserves = Readonly<Record<Genre, ReadonlyMap<string, string>>>;

export interface Citation {
  readonly genre: Genre;
  readonly id: string;
  /** Le lieu qui le réserve. */
  readonly lieu: string;
  /** L'objet qui le cite (`id` le plus proche), `null`: aucun. */
  readonly par: string | null;
  /** Où, dans le fichier: `objects[3].type`. */
  readonly chemin: string;
}

/** Les champs qui nomment une ressource: d'une carte ou d'un meuble, et d'un plan. */
const CLES_RESSOURCE = new Set(['resource', 'fiche']);

/**
 * Les champs qui nomment toujours un objet de sac, jamais un meuble, même du même nom. Tirés des
 * schémas (`ItemIdSchema`): `tests/champs-nommes.test.ts` les compare et dit ce qui manque.
 */
export const CLES_D_OBJET: ReadonlySet<string> = new Set([
  'accepts',
  'bait',
  'dailyNeeds',
  'disliked',
  'food',
  'from',
  'item',
  'items',
  'liked',
  'loved',
  'paper',
  'seed',
  'ticket',
  'to',
]);
/** Une liste sans ses noms; ses objets restent, à leur rang. */
const sansTextes = (valeur: unknown): unknown =>
  Array.isArray(valeur) ? valeur.map((v: unknown) => (typeof v === 'string' ? null : v)) : valeur;

/** Les natures d'un plan qui n'ont aucune ressource placée (`x`, `y`): aucun meuble n'en vient. */
function naturesAbsentes({
  ressources,
}: Readonly<Record<string, unknown>>): (n: string) => boolean {
  if (!Array.isArray(ressources)) return () => false;
  const natures = new Set(
    ressources.flatMap((r: unknown) => {
      const { nature, x, y } = (r ?? {}) as { nature?: unknown; x?: unknown; y?: unknown };
      return x === undefined || y === undefined ? [] : [nature];
    }),
  );
  return (nature) => !natures.has(nature);
}

/**
 * Ce que ce JSON cite de réservé. Un meuble: posé, vendu, offert, fabriqué, en réserve (clé d'un
 * `stock`). Un champ `type` n'en nomme un que sur un objet posé, qui a une place ou un identifiant
 * (ailleurs: une condition, un événement); un champ `id` jamais, ni un champ d'objet
 * de sac (`CLES_D_OBJET`); les essences et les modèles d'une
 * `vegetation` non plus. Une ressource: seulement là où un champ la nomme (`CLES_RESSOURCE`).
 */
export function citationsDe(json: unknown, reserves: Reserves): Citation[] {
  const trouvees: Citation[] = [];
  const pile: string[] = [];
  const noter = (genre: Genre, id: string, par: string | null): void => {
    const lieu = reserves[genre].get(id);
    if (lieu !== undefined)
      trouvees.push({ genre, id, lieu, par, chemin: pile.join('').replace(/^\./, '') });
  };
  const visiter = (node: unknown, par: string | null): void => {
    if (typeof node === 'string') noter('meuble', node, par);
    if (typeof node !== 'object' || node === null) return;
    if (Array.isArray(node)) {
      for (const [rang, item] of node.entries()) {
        pile.push(`[${String(rang)}]`);
        visiter(item, par);
        pile.pop();
      }
      return;
    }
    const objet = node as Readonly<Record<string, unknown>>;
    const pose = 'id' in objet || ('x' in objet && 'y' in objet);
    const nom = typeof objet.id === 'string' ? objet.id : par;
    for (const [cle, valeur] of Object.entries(objet)) {
      if (cle === 'id' || cle === 'vegetation' || (cle === 'type' && !pose)) continue;
      pile.push(`.${cle}`);
      noter('meuble', cle, nom);
      if (CLES_RESSOURCE.has(cle)) {
        if (typeof valeur === 'string') noter('ressource', valeur, nom);
      } else if (CLES_D_OBJET.has(cle)) {
        // S'il se pose, c'est la fiche de l'objet qui cite le meuble (`prop`).
        if (typeof valeur !== 'string') visiter(sansTextes(valeur), nom);
      } else if (cle === 'type_ressource' && typeof valeur === 'object' && valeur !== null) {
        const absente = naturesAbsentes(objet);
        visiter(Object.fromEntries(Object.entries(valeur).filter(([n]) => !absente(n))), nom);
      } else visiter(valeur, nom);
      pile.pop();
    }
  };
  visiter(json, null);
  return trouvees;
}

/**
 * Où ce JSON nomme l'un de ces modèles 3D (`reserves`: modèle, lieu dont le lot a son fichier). Un
 * modèle se nomme par bien des champs (`model`, états, véhicules, plan): tout texte égal à son nom
 * compte, sauf un `id`.
 */
export function modelesCites(
  json: unknown,
  reserves: ReadonlyMap<string, string>,
): { readonly modele: string; readonly lieu: string; readonly chemin: string }[] {
  const trouves: { modele: string; lieu: string; chemin: string }[] = [];
  const visiter = (node: unknown, chemin: string): void => {
    if (typeof node === 'string') {
      const lieu = reserves.get(node);
      if (lieu !== undefined) trouves.push({ modele: node, lieu, chemin });
    } else if (Array.isArray(node))
      node.forEach((item: unknown, rang) => {
        visiter(item, `${chemin}[${String(rang)}]`);
      });
    else if (typeof node === 'object' && node !== null)
      for (const [cle, valeur] of Object.entries(node))
        if (cle !== 'id') visiter(valeur, chemin === '' ? cle : `${chemin}.${cle}`);
  };
  visiter(json, '');
  return trouves;
}

/** Une citation refusée, en clair: où elle est, puis quoi faire. */
export function direOu({ chemin, par }: Citation): string {
  return `${chemin === '' ? '' : `, en « ${chemin} »`}${par === null ? '' : ` (« ${par} »)`}`;
}
export function direQuoiFaire({ genre, id, lieu }: Citation): string {
  const lot = `donnees-src/lieux/${lieu}/lot.json`;
  return genre === 'meuble'
    ? `À faire: citer un autre meuble, renommer ce qui porterait ce nom par hasard, ou, si plusieurs lieux se servent de « ${id} », retirer sa série des « series » de ${lot}`
    : `À faire: citer une autre ressource, renommer ce qui porterait ce nom par hasard, ou, si plusieurs lieux se servent de « ${id} », la retirer des « ressources » de ${lot}`;
}

/** Sans ce qui est à ce lieu: chez lui, tout se cite. */
export function horsDe(reserves: Reserves, lieu: string | null): Reserves {
  const autres = (de: ReadonlyMap<string, string>): Map<string, string> =>
    new Map([...de].filter(([, a]) => a !== lieu));
  return { meuble: autres(reserves.meuble), ressource: autres(reserves.ressource) };
}

/** Les meubles de chaque série, par identifiant. */
export function meublesParSerie(paquet: string): Map<string, string[]> {
  const dossier = path.join(paquet, MEUBLES);
  const series = new Map<string, string[]>();
  for (const nom of existsSync(dossier) ? readdirSync(dossier).sort() : []) {
    if (!nom.endsWith('.json')) continue;
    const { series: serie } = lireJson(path.join(dossier, nom)) as { series?: unknown };
    if (typeof serie !== 'string') continue;
    series.set(serie, [...(series.get(serie) ?? []), nom.slice(0, -'.json'.length)]);
  }
  return series;
}

/** Les fiches de lot du paquet, dans l'ordre des lieux; chacune se lit quand on la demande. */
export function fichesDeLot(paquet: string): { lieu: string; fichier: string }[] {
  const base = path.join(paquet, 'donnees-src', 'lieux');
  return (existsSync(base) ? readdirSync(base).sort() : [])
    .map((lieu) => ({ lieu, fichier: path.join(base, lieu, 'lot.json') }))
    .filter(({ fichier }) => existsSync(fichier));
}

/**
 * Les sources d'un lieu à lots hors de son plan (quêtes, commerces, services...), en chemins depuis
 * son dossier de `donnees-src/`: fermé, il n'est pas monté dans `donnees/`, et on les lit là.
 */
export function sourcesHorsPlan(paquet: string, lieu: string): string[] {
  const dossier = path.join(paquet, 'donnees-src', 'lieux', lieu);
  if (!existsSync(path.join(dossier, 'lot.json'))) return [];
  return readdirSync(dossier, { recursive: true, encoding: 'utf8' })
    .map((file) => file.split(path.sep).join('/'))
    .filter((file) => file.endsWith('.json') && file !== 'lot.json' && !file.startsWith('plan/'))
    .sort();
}

/** Ce qu'une fiche de lot réclame est à un seul lieu, et une série a des meubles: sinon, la faute. */
export function fauteDeReclame(
  { lieu, fichier }: { readonly lieu: string; readonly fichier: string },
  reclames: readonly string[],
  series: readonly string[],
  pris: Map<string, string>,
  parSerie: ReadonlyMap<string, unknown>,
): string | null {
  for (const reclame of reclames) {
    const autre = pris.get(reclame);
    if (autre !== undefined)
      return `${fichier}: ${reclame} déjà dans le lot de ${autre}: une seule des deux fiches la garde, ou aucune si les deux lieux s'en servent`;
    pris.set(reclame, lieu);
  }
  const inconnue = series.find((id) => !parSerie.has(id));
  return inconnue === undefined
    ? null
    : `${fichier}: série « ${inconnue} » d'aucun meuble de ${MEUBLES}/ (champ « series » des fiches)`;
}

/** Ce que les réserves demandent à une fiche de lot; la fabrication, elle, la contrôle en entier. */
const ReclameSchema = v.object({
  series: v.optional(v.array(IdDeLot), []),
  ressources: v.optional(v.array(IdDeLot), []),
});

/**
 * Les réserves de tous les lots du paquet. Une fiche fausse est dite à `dire` et ne réserve rien;
 * sans `dire`, elle lève.
 */
export function reservesDuPaquet(
  paquet: string,
  dire: (faute: string) => void = (faute) => {
    throw new Error(faute);
  },
): Reserves {
  const meuble = new Map<string, string>();
  const ressource = new Map<string, string>();
  const essayer = <T>(lire: () => T): T | null => {
    try {
      return lire();
    } catch (error) {
      dire(error instanceof Error ? error.message : String(error));
      return null;
    }
  };
  const fiches = fichesDeLot(paquet);
  const parSerie = fiches.length === 0 ? null : essayer(() => meublesParSerie(paquet));
  if (parSerie === null) return { meuble, ressource };
  const pris = new Map<string, string>();
  for (const fiche of fiches) {
    const json = essayer(() => lireJson(fiche.fichier));
    if (json === null) continue;
    const lu = v.safeParse(ReclameSchema, json);
    if (!lu.success) {
      const [issue] = lu.issues;
      dire(`${fiche.fichier}: « ${v.getDotPath(issue) ?? 'la fiche'} »: ${issue.message}`);
      continue;
    }
    const { series, ressources } = lu.output;
    const reclames = [
      ...series.map((id) => `série « ${id} »`),
      ...ressources.map((id) => `ressource « ${id} »`),
    ];
    const faute = fauteDeReclame(fiche, reclames, series, pris, parSerie);
    if (faute !== null) {
      dire(faute);
      continue;
    }
    for (const id of series.flatMap((s) => parSerie.get(s) ?? [])) meuble.set(id, fiche.lieu);
    for (const id of ressources) ressource.set(id, fiche.lieu);
  }
  return { meuble, ressource };
}
