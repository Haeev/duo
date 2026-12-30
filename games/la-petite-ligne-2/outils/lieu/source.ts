/**
 * Lire et écrire le dossier de plan d'un lieu (`donnees-src/lieux/<lieu>/plan/`, ADR 0024), et
 * ce que la chaîne lit des données du jeu (fiches de meubles, fiches de bâtiments).
 */
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import * as v from 'valibot';
import { ecrireTout } from './ecriture.ts';
import { EnsembleSchema, type Ensemble } from './ensembles.ts';
import { mettreEnForme } from './format.ts';
import { retoucher } from './retouche.ts';
import {
  cheminInterieur,
  ErreurPlan,
  FICHIER_ETAGES,
  FICHIER_EXCEPTIONS,
  FICHIERS,
  InterieurSchema,
  validerFichier,
  type CleFichier,
  type Interieur,
  type PlanSource,
} from './schema.ts';
import type { ReglesRues } from './rues.ts';
import type { ReglesVoies } from './voies.ts';

/** Le paquet du jeu (`games/la-petite-ligne-2`). */
export const PAQUET = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..');

/** Dossier de plan d'un lieu. */
export function dossierPlan(lieu: string, paquet: string = PAQUET): string {
  return path.join(paquet, 'donnees-src', 'lieux', lieu, 'plan');
}

/** Dossier des données du jeu d'un lieu (les fichiers fabriqués y vont). */
export function dossierLieu(lieu: string, paquet: string = PAQUET): string {
  return path.join(paquet, 'donnees', 'lieux', lieu);
}

function lireJson(file: string, chemin: string): unknown {
  if (!existsSync(file)) throw new ErreurPlan([`${chemin}: fichier absent`]);
  try {
    return JSON.parse(readFileSync(file, 'utf8')) as unknown;
  } catch (error) {
    throw new ErreurPlan([`${chemin}: JSON illisible (${String(error)})`]);
  }
}

/** Lit et valide la forme de tous les fichiers du plan. Les fautes de fond: `validerPlan`. */
export function lirePlan(dossier: string): PlanSource {
  const lire = <const TSchema extends v.GenericSchema>(fichier: {
    readonly chemin: string;
    readonly schema: TSchema;
  }): v.InferOutput<TSchema> =>
    validerFichier(
      fichier.schema,
      lireJson(path.join(dossier, fichier.chemin), fichier.chemin),
      fichier.chemin,
    );
  const lieu = lire(FICHIERS.lieu);
  // Un nom de fichier mal écrit (`etage.json`) ne se perd pas en silence.
  const connus = new Set<string>([
    FICHIER_ETAGES.chemin,
    FICHIER_EXCEPTIONS,
    ...Object.values(FICHIERS).map(({ chemin }) => chemin),
  ]);
  const inconnus = fichiersJson(path.join(dossier, 'dehors'))
    .map((name) => `dehors/${name}`)
    .filter((chemin) => !connus.has(chemin));
  if (inconnus.length > 0)
    throw new ErreurPlan(
      inconnus.map(
        (chemin) => `${chemin}: fichier inconnu (attendus: ${[...connus].sort().join(', ')})`,
      ),
    );
  const interieurs: Record<string, Interieur> = {};
  for (const id of lieu.interieurs) {
    const chemin = cheminInterieur(id);
    interieurs[id] = validerFichier(
      InterieurSchema,
      lireJson(path.join(dossier, chemin), chemin),
      chemin,
    );
  }
  const dossierInterieurs = path.join(dossier, 'interieurs');
  const orphelins = existsSync(dossierInterieurs)
    ? readdirSync(dossierInterieurs)
        .filter((name) => name.endsWith('.json'))
        .map((name) => name.slice(0, -'.json'.length))
        .filter((id) => !lieu.interieurs.includes(id))
    : [];
  if (orphelins.length > 0)
    throw new ErreurPlan(
      orphelins.map(
        (id) =>
          `${cheminInterieur(id)}: intérieur absent de la liste « interieurs » de lieu.json (ajoute-le, ou retire le fichier)`,
      ),
    );
  return {
    lieu,
    zones: lire(FICHIERS.zones),
    eauRail: lire(FICHIERS.eauRail),
    chemins: lire(FICHIERS.chemins),
    batiments: lire(FICHIERS.batiments),
    sols: lire(FICHIERS.sols),
    reperes: lire(FICHIERS.reperes),
    nature: lire(FICHIERS.nature),
    conditions: lire(FICHIERS.conditions),
    mobilier: lire(FICHIERS.mobilier),
    histoire: lire(FICHIERS.histoire),
    ...(existsSync(path.join(dossier, FICHIER_ETAGES.chemin))
      ? { etages: lire(FICHIER_ETAGES) }
      : {}),
    interieurs,
  };
}

/** Le texte de chaque fichier du plan, par chemin relatif au dossier (mise en forme stable). */
export function textesDuPlan(plan: PlanSource): Map<string, string> {
  const textes = new Map<string, string>();
  for (const cle of Object.keys(FICHIERS) as CleFichier[])
    textes.set(FICHIERS[cle].chemin, mettreEnForme(plan[cle]));
  if (plan.etages !== undefined) textes.set(FICHIER_ETAGES.chemin, mettreEnForme(plan.etages));
  for (const [id, interieur] of Object.entries(plan.interieurs))
    textes.set(cheminInterieur(id), mettreEnForme(interieur));
  return textes;
}

/** Le texte de chaque fichier du plan tel qu'il se lit aujourd'hui; vide si `dossier` est neuf. */
function textesLus(dossier: string): Map<string, string> {
  if (!existsSync(path.join(dossier, FICHIERS.lieu.chemin))) return new Map();
  return textesDuPlan(lirePlan(dossier));
}

/**
 * Les fichiers du plan à réécrire, avec leur texte: ceux dont le contenu (une fois lu) change, et
 * eux seuls. Un fichier qui a la mise en forme de la chaîne la garde; un autre est retouché sur
 * place, pour que le diff ne montre que ce qui change.
 */
export function textesAEcrire(dossier: string, plan: PlanSource): Map<string, string> {
  const anciens = textesLus(dossier);
  const textes = new Map<string, string>();
  for (const [chemin, neuf] of textesDuPlan(plan)) {
    const ancien = anciens.get(chemin);
    if (ancien === neuf) continue;
    const file = path.join(dossier, chemin);
    const disque = existsSync(file) ? readFileSync(file, 'utf8') : null;
    if (disque === neuf) continue;
    textes.set(
      chemin,
      disque === null || ancien === undefined || disque === ancien
        ? neuf
        : retoucher(disque, JSON.parse(ancien), JSON.parse(neuf)),
    );
  }
  return textes;
}

/**
 * Écrit les fichiers du plan dont le contenu a changé et rend leurs chemins (relatifs au dossier).
 * Un fichier intact n'est pas réécrit: sa date ne bouge pas, le diff ne montre que l'objet touché.
 */
export function ecrirePlan(
  dossier: string,
  plan: PlanSource,
  textes: ReadonlyMap<string, string> = textesAEcrire(dossier, plan),
): string[] {
  ecrireTout(new Map([...textes].map(([chemin, texte]) => [path.join(dossier, chemin), texte])));
  return [...textes.keys()];
}

/** Dossier du gabarit: un plan vide et valide (une zone, un quai), le départ de tout lieu neuf. */
export function dossierGabarit(paquet: string = PAQUET): string {
  return path.join(paquet, 'donnees-src', '_gabarits', 'plan');
}

/**
 * Crée le dossier de plan d'un lieu neuf depuis le gabarit et rend les fichiers écrits. Le plan
 * obtenu se fabrique tel quel: on le remplit ensuite, fichier par fichier.
 */
export function creerPlan(lieu: string, paquet: string = PAQUET): string[] {
  if (!/^[a-z][a-z0-9-]{0,39}$/.test(lieu))
    throw new ErreurPlan([
      `identifiant de lieu « ${lieu} »: minuscules, chiffres et traits d'union, 40 caractères au plus`,
    ]);
  const dossier = dossierPlan(lieu, paquet);
  if (existsSync(dossier))
    throw new ErreurPlan([`le plan du lieu « ${lieu} » existe déjà (${dossier})`]);
  const gabarit = lirePlan(dossierGabarit(paquet));
  return ecrirePlan(dossier, { ...gabarit, lieu: { ...gabarit.lieu, id: lieu, nom: lieu } });
}

/** Ce que la chaîne lit d'une fiche de meuble du jeu (`donnees/commun/meubles/<type>.json`). */
export interface FicheMeuble {
  /** Modèle dessiné par le rendu. */
  readonly model: string;
  /** Emprise en cases, façade au sud. */
  readonly w: number;
  readonly h: number;
  /** Vrai s'il bloque la marche. */
  readonly solid: boolean;
}

/** États et fumée d'une fiche de bâtiment, tels que le plan peut les citer. */
export interface HabillageBatiment {
  readonly etats: readonly string[];
  readonly fumee: boolean;
}

/** Les données du jeu dont dépend la fabrication d'un lieu. */
export interface Contexte {
  readonly meubles: ReadonlyMap<string, FicheMeuble>;
  /** Identifiants des fiches de bâtiments du lieu (`donnees/lieux/<lieu>/batiments/<id>.json`). */
  readonly fichesBatiments: ReadonlySet<string>;
  /**
   * Ce que le plan cite d'une fiche de bâtiment: ses états et s'il a un conduit qui fume. Absent
   * (contexte de test): ces citations ne se contrôlent pas.
   */
  readonly habillages?: ReadonlyMap<string, HabillageBatiment>;
  /** Absent (contexte de test): l'emprise des voies ne se contrôle pas. */
  readonly voies?: ReglesVoies;
  /** Absent (contexte de test): trottoirs et passages piétons ne se contrôlent pas. */
  readonly rues?: ReglesRues;
  /** Ensembles de meubles (`donnees-src/ensembles/<id>.json`), pour l'opération `poser-ensemble`. */
  readonly ensembles?: ReadonlyMap<string, Ensemble>;
  /**
   * Modèles du catalogue des décors (`assets/commun/decors/decors.json`): l'obstacle d'un verrou
   * doit y être, ou attendre dans `modeles_attendus`. Absent (contexte de test): pas de contrôle.
   */
  readonly decors?: ReadonlySet<string>;
  /**
   * Foule d'ambiance du lieu (`donnees-src/lieux/<lieu>/foule.json`, ADR 0026), lue telle quelle:
   * la fabrication la valide contre la carte et la copie dans `donnees/lieux/<lieu>/`. Absente:
   * le lieu n'a pas de foule (rien n'est écrit).
   */
  readonly foule?: unknown;
}

/** Source de la foule d'un lieu, hors du dossier du plan (ADR 0026). */
export function fichierFoule(lieu: string, paquet: string = PAQUET): string {
  return path.join(paquet, 'donnees-src', 'lieux', lieu, 'foule.json');
}

/** Les modèles du catalogue des décors; un paquet sans catalogue n'en a aucun. */
export function chargerCatalogueDecors(paquet: string = PAQUET): Set<string> {
  const file = path.join(paquet, 'assets', 'commun', 'decors', 'decors.json');
  if (!existsSync(file)) return new Set();
  const models = champ(JSON.parse(readFileSync(file, 'utf8')) as unknown, 'models');
  return new Set(typeof models === 'object' && models !== null ? Object.keys(models) : []);
}

/** Dossier des ensembles de meubles (hors du jeu: rien n'en est embarqué). */
export function dossierEnsembles(paquet: string = PAQUET): string {
  return path.join(paquet, 'donnees-src', 'ensembles');
}

/** Les ensembles de meubles, par identifiant (le nom du fichier). Lève `ErreurPlan`. */
export function chargerEnsembles(paquet: string = PAQUET): Map<string, Ensemble> {
  const ensembles = new Map<string, Ensemble>();
  const dossier = dossierEnsembles(paquet);
  for (const name of fichiersJson(dossier)) {
    const id = name.slice(0, -'.json'.length);
    const chemin = `ensembles/${name}`;
    const ensemble = validerFichier(
      EnsembleSchema,
      lireJson(path.join(dossier, name), chemin),
      chemin,
    );
    if (ensemble.id !== id)
      throw new ErreurPlan([
        `${chemin}: « id » vaut « ${ensemble.id} », le fichier s'appelle « ${id} »`,
      ]);
    ensembles.set(id, ensemble);
  }
  return ensembles;
}

function champ(data: unknown, key: string): unknown {
  return typeof data === 'object' && data !== null
    ? (data as Readonly<Record<string, unknown>>)[key]
    : undefined;
}

function fichiersJson(dossier: string): string[] {
  return existsSync(dossier)
    ? readdirSync(dossier)
        .filter((name) => name.endsWith('.json'))
        .sort()
    : [];
}

const CaisseSchema = v.strictObject({
  longueur: v.number(),
  largeur: v.number(),
  marge: v.number(),
});
const Raison = v.pipe(v.string(), v.minLength(10));
const VoiesSchema = v.strictObject({
  schema: v.literal(1),
  dit: v.string(),
  caisses: v.strictObject({ train: CaisseSchema, tram: CaisseSchema }),
  bogies: v.number(),
  permis: v.record(
    v.string(),
    v.variant('place', [
      v.strictObject({ place: v.literal('bout'), raison: Raison }),
      v.strictObject({ place: v.literal('travers'), raison: Raison }),
      v.strictObject({ place: v.literal('voie'), voies: v.array(v.string()), raison: Raison }),
    ]),
  ),
  objets: v.record(v.string(), v.strictObject({ voie: v.string(), raison: Raison })),
  batiments: v.record(v.string(), Raison),
  hauteurs: v.exactOptional(
    v.strictObject({
      dit: v.string(),
      pente: v.number(),
      rail: v.number(),
      abord: v.number(),
      pied: v.number(),
      pile: v.number(),
      matiere: v.number(),
    }),
  ),
});

const Exceptions = v.record(
  v.string(),
  v.array(v.strictObject({ meubles: v.pipe(v.array(v.string()), v.minLength(1)), raison: Raison })),
);
const RuesSchema = v.strictObject({
  schema: v.literal(1),
  dit: v.string(),
  libre: v.pipe(v.number(), v.integer(), v.minValue(1), v.maxValue(6)),
  passage: v.strictObject({ largeur: v.number(), chaussee: v.number() }),
  exceptions: v.strictObject({ trottoir: Exceptions, passage: Exceptions }),
});

/** Les règles des trottoirs et passages piétons; un paquet sans ce fichier n'en a pas. */
export function chargerRues(paquet: string): ReglesRues | undefined {
  const nom = 'donnees-src/pose/rues.json';
  const file = path.join(paquet, nom);
  if (!existsSync(file)) return undefined;
  const lu = v.safeParse(RuesSchema, lireJson(file, nom));
  if (!lu.success) throw new ErreurPlan(lu.issues.map((i) => `${nom}: ${i.message}`));
  const { libre, passage, exceptions } = lu.output;
  const table = (e: v.InferOutput<typeof Exceptions>): ReadonlyMap<string, readonly string[]> =>
    new Map(Object.entries(e).map(([lieu, liste]) => [lieu, liste.flatMap((x) => x.meubles)]));
  return {
    libre,
    passage,
    exceptions: { trottoir: table(exceptions.trottoir), passage: table(exceptions.passage) },
  };
}

/** Les règles d'emprise des voies; un paquet sans ce fichier n'en a pas. Lève `ErreurPlan`. */
export function chargerVoies(paquet: string = PAQUET): ReglesVoies | undefined {
  const file = path.join(paquet, 'donnees-src', 'pose', 'voies.json');
  if (!existsSync(file)) return undefined;
  const lu = v.safeParse(VoiesSchema, lireJson(file, 'donnees-src/pose/voies.json'));
  if (!lu.success)
    throw new ErreurPlan(lu.issues.map((i) => `donnees-src/pose/voies.json: ${i.message}`));
  const { caisses, bogies, permis, objets, batiments, hauteurs } = lu.output;
  return {
    ...(hauteurs === undefined ? {} : { hauteurs }),
    caisses,
    bogies,
    permis: new Map(Object.entries(permis)),
    objets: new Map(Object.entries(objets).map(([id, { voie }]) => [id, voie])),
    batiments: new Set(Object.keys(batiments)),
  };
}

export function chargerContexte(lieu: string, paquet: string = PAQUET): Contexte {
  const meubles = new Map<string, FicheMeuble>();
  const dossier = path.join(paquet, 'donnees', 'commun', 'meubles');
  for (const name of fichiersJson(dossier)) {
    const fiche = JSON.parse(readFileSync(path.join(dossier, name), 'utf8')) as unknown;
    const model = champ(fiche, 'model');
    const w = champ(champ(fiche, 'size'), 'w');
    const h = champ(champ(fiche, 'size'), 'h');
    if (typeof model !== 'string' || typeof w !== 'number' || typeof h !== 'number')
      throw new ErreurPlan([
        `donnees/commun/meubles/${name}: fiche sans « model » ou sans « size »`,
      ]);
    meubles.set(name.slice(0, -'.json'.length), {
      model,
      w,
      h,
      solid: champ(fiche, 'solid') === true,
    });
  }
  const dossierBatiments = path.join(dossierLieu(lieu, paquet), 'batiments');
  const habillages = new Map<string, HabillageBatiment>();
  for (const name of fichiersJson(dossierBatiments)) {
    const fiche = JSON.parse(readFileSync(path.join(dossierBatiments, name), 'utf8')) as unknown;
    const etats = champ(fiche, 'etats');
    const options = champ(fiche, 'options');
    habillages.set(name.slice(0, -'.json'.length), {
      etats: typeof etats === 'object' && etats !== null ? Object.keys(etats) : [],
      fumee:
        Array.isArray(options) &&
        options.some((o) => champ(o, 'piece') === 'cheminee' && champ(o, 'fumee') === true),
    });
  }
  const fichesBatiments = new Set(habillages.keys());
  const voies = chargerVoies(paquet);
  const rues = chargerRues(paquet);
  return {
    ...(voies === undefined ? {} : { voies }),
    ...(rues === undefined ? {} : { rues }),
    meubles,
    fichesBatiments,
    habillages,
    ensembles: chargerEnsembles(paquet),
    decors: chargerCatalogueDecors(paquet),
    ...(existsSync(fichierFoule(lieu, paquet))
      ? { foule: lireJson(fichierFoule(lieu, paquet), `donnees-src/lieux/${lieu}/foule.json`) }
      : {}),
  };
}
