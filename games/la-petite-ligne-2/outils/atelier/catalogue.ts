/**
 * L'Atelier, outil C2: le catalogue des meubles, côté Node. Il lit les fiches
 * (`donnees/commun/meubles/`), les mesures des modèles livrés (`assets/commun/decors/decors.json`),
 * les familles de pose et les plages du contrôle (`donnees-src/pose/familles.json`, `mesures.json`),
 * compte les poses dans Aubrune, et en tire:
 *
 * - les entrées du catalogue (`CatalogueEntry`), que la page de l'Atelier dessine à l'échelle;
 * - l'index cherchable versionné (`docs/production/atelier/catalogue.md`);
 * - le contrôle des fiches (constats par règle et gravité) et son relevé.
 *
 * Les fonctions de calcul sont pures (données passées en argument); seules les fonctions `lire*`
 * touchent au disque. Lancé par Node tel quel: imports relatifs avec l'extension `.ts`.
 */
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import * as v from 'valibot';
import type { CatalogueEntry, CatalogueFinding } from '../../src/atelier/types.ts';
import {
  FamillesSchema,
  lireFichePose,
  resoudrePose,
  type Familles,
  type FichePose,
} from '../lieu/pose.ts';

export const PAQUET = path.resolve(import.meta.dirname, '..', '..');
/** Dépôt (racine du monorepo): les documents y sont rangés. */
const DEPOT = path.resolve(PAQUET, '..', '..');
export const INDEX = path.join(DEPOT, 'docs', 'production', 'atelier', 'catalogue.md');
export const RELEVE = path.join(DEPOT, 'docs', 'jeux', 'jeu-1', 'refonte', 'controle-meubles.md');
/** Lieu dont on compte les poses (le seul lieu de production à ce jour). */
const LIEU_COMPTE = 'aubrune';

// ---------------------------------------------------------------------------------------------
// Données

const Metres = v.pipe(v.number(), v.finite(), v.minValue(0), v.maxValue(20));
const Plage = v.tuple([Metres, Metres]);
const Nom = v.pipe(v.string(), v.regex(/^[a-z][a-z0-9-]{0,39}$/));
const Texte = v.pipe(v.string(), v.minLength(1));

/** Les règles du contrôle des fiches, dans l'ordre du relevé. */
export const REGLES_FICHES = [
  'sans-modele',
  'deborde-emprise',
  'emprise-vide',
  'assise-hauteur',
  'assise-hors-modele',
  'assise-famille',
  'siege-sans-assise',
  'couchage-famille',
  'plateau-trop-haut',
  'plateau-trop-grand',
  'taille-famille',
  'taille-nom',
  'fixe-deplacable',
  'haut-porte',
  'sous-plafond',
  'haut-non-declare',
] as const;
export type RegleFiche = (typeof REGLES_FICHES)[number];

const RegleSchema = v.strictObject({ gravite: v.picklist(['erreur', 'alerte']), dit: Texte });

const Mesures = v.strictObject({
  h: v.exactOptional(Plage),
  long: v.exactOptional(Plage),
  /** Le plus petit côté du modèle au sol. */
  larg: v.exactOptional(Plage),
});

export const MesuresSchema = v.strictObject({
  schema: v.literal(1),
  dit: Texte,
  humain: Metres,
  porte: Metres,
  plafond: Metres,
  assise: v.strictObject({ min: Metres, max: Metres }),
  tolerance: Metres,
  remplissage: v.pipe(v.number(), v.minValue(0), v.maxValue(1)),
  seuilHaut: Metres,
  famillesAssises: v.array(Nom),
  famillesCouchage: v.array(Nom),
  debordAdmis: v.array(Nom),
  dehors: v.array(Nom),
  hautExempte: v.array(Nom),
  /** Familles réservées aux meubles que le joueur ne déplace pas (`placeable: false`). */
  famillesFixes: v.array(Nom),
  regles: v.strictObject(
    Object.fromEntries(REGLES_FICHES.map((id) => [id, RegleSchema])) as Record<
      RegleFiche,
      typeof RegleSchema
    >,
  ),
  familles: v.record(Nom, Mesures),
  noms: v.record(Nom, v.strictObject({ ...Mesures.entries, dit: Texte })),
});
export type MesuresFiches = v.InferOutput<typeof MesuresSchema>;

/** Ce qu'on lit d'un modèle du manifeste des décors. */
export interface ModeleMesure {
  readonly w: number;
  readonly d: number;
  readonly h: number;
  readonly seat?: { readonly height: number; readonly front: number };
}

/** Ce qu'on lit d'une fiche de meuble, en plus de sa règle de pose. */
export interface FicheCatalogue {
  readonly pose: FichePose;
  readonly nom: string;
  readonly modele: string;
  readonly assise: {
    readonly places: number;
    readonly height?: number;
    readonly front?: number;
  } | null;
  readonly couchage: { readonly places: number } | null;
  readonly tabletop: Readonly<Record<string, number>> | null;
  /** `placeable` de la fiche: le joueur le pose et le déplace en mode déco. */
  readonly deplacable: boolean;
}

export interface DonneesCatalogue {
  readonly fiches: ReadonlyMap<string, FicheCatalogue>;
  readonly modeles: Readonly<Record<string, ModeleMesure>>;
  readonly familles: Familles;
  readonly mesures: MesuresFiches;
  /** Poses par type de meuble dans le lieu compté. */
  readonly poses: ReadonlyMap<string, number>;
}

const FicheBrute = v.object({
  name: v.string(),
  model: v.string(),
  placeable: v.optional(v.boolean()),
  bricks: v.optional(
    v.array(
      v.looseObject({
        brick: v.string(),
        // Les autres briques nomment autrement ces champs (`places` d'un abri est une liste).
        seats: v.optional(v.unknown()),
        places: v.optional(v.unknown()),
        height: v.optional(v.unknown()),
        front: v.optional(v.unknown()),
      }),
    ),
  ),
});

const ManifesteBrut = v.object({
  models: v.record(
    v.string(),
    v.object({
      size: v.object({ w: v.number(), d: v.number(), h: v.number() }),
      seat: v.optional(v.object({ height: v.number(), front: v.number() })),
    }),
  ),
});

export class ErreurCatalogue extends Error {}

function lireJson(file: string): unknown {
  if (!existsSync(file)) throw new ErreurCatalogue(`${path.relative(PAQUET, file)}: absent`);
  try {
    return JSON.parse(readFileSync(file, 'utf8')) as unknown;
  } catch (error) {
    throw new ErreurCatalogue(`${path.relative(PAQUET, file)}: JSON illisible (${String(error)})`);
  }
}

function valider<T extends v.GenericSchema>(
  schema: T,
  data: unknown,
  ou: string,
): v.InferOutput<T> {
  const lu = v.safeParse(schema, data);
  if (lu.success) return lu.output;
  const fautes = lu.issues.map((issue) => {
    const chemin = (issue.path ?? []).map((p) => String(p.key)).join('.');
    return `${ou}${chemin === '' ? '' : ` (${chemin})`}: ${issue.message}`;
  });
  throw new ErreurCatalogue(fautes.join('\n'));
}

function jsonDe(dossier: string): string[] {
  return existsSync(dossier)
    ? readdirSync(dossier)
        .filter((name) => name.endsWith('.json'))
        .sort()
    : [];
}

/** Une fiche de meuble décodée (JSON), vue par le catalogue; lève si elle est illisible. */
export function lireFicheCatalogue(id: string, data: unknown): FicheCatalogue {
  const pose = lireFichePose(id, data);
  if (pose === null) throw new ErreurCatalogue(`${id}: fiche sans « size » ou « solid » lisibles`);
  const brute = valider(FicheBrute, data, `donnees/commun/meubles/${id}.json`);
  const sit = brute.bricks?.find((b) => b.brick === 'sit');
  const sleep = brute.bricks?.find((b) => b.brick === 'sleep');
  const num = (x: unknown): number | undefined => (typeof x === 'number' ? x : undefined);
  const height = num(sit?.height);
  const front = num(sit?.front);
  const tabletop = (data as { placement?: { tabletop?: Record<string, number> } }).placement
    ?.tabletop;
  return {
    pose,
    nom: brute.name,
    modele: brute.model,
    assise:
      sit === undefined
        ? null
        : {
            places: num(sit.seats) ?? 1,
            ...(height === undefined ? {} : { height }),
            ...(front === undefined ? {} : { front }),
          },
    couchage: sleep === undefined ? null : { places: num(sleep.places) ?? 1 },
    tabletop: tabletop ?? null,
    deplacable: brute.placeable === true,
  };
}

/** Compte les meubles posés par type dans un lieu (carte, intérieurs, logements). */
export function compterPoses(paquet: string, lieu: string): Map<string, number> {
  const dossier = path.join(paquet, 'donnees', 'lieux', lieu);
  const compte = new Map<string, number>();
  const ajouter = (type: unknown): void => {
    if (typeof type === 'string') compte.set(type, (compte.get(type) ?? 0) + 1);
  };
  const objets = (data: unknown): void => {
    const liste = (data as { objects?: unknown }).objects;
    if (Array.isArray(liste)) for (const o of liste) ajouter((o as { type?: unknown }).type);
  };
  objets(lireJson(path.join(dossier, 'carte.json')));
  for (const name of jsonDe(path.join(dossier, 'interieurs')))
    objets(lireJson(path.join(dossier, 'interieurs', name)));
  for (const name of jsonDe(path.join(dossier, 'logements'))) {
    const meubles = (lireJson(path.join(dossier, 'logements', name)) as { furnished?: unknown })
      .furnished;
    if (Array.isArray(meubles)) for (const m of meubles) ajouter((m as { prop?: unknown }).prop);
  }
  return compte;
}

/** Tout ce que le catalogue lit, depuis le paquet du jeu. */
export function lireDonneesCatalogue(paquet: string = PAQUET): DonneesCatalogue {
  const dossierMeubles = path.join(paquet, 'donnees', 'commun', 'meubles');
  const fiches = new Map<string, FicheCatalogue>();
  for (const name of jsonDe(dossierMeubles)) {
    const id = name.slice(0, -'.json'.length);
    fiches.set(id, lireFicheCatalogue(id, lireJson(path.join(dossierMeubles, name))));
  }
  const manifeste = valider(
    ManifesteBrut,
    lireJson(path.join(paquet, 'assets', 'commun', 'decors', 'decors.json')),
    'assets/commun/decors/decors.json',
  );
  const modeles: Record<string, ModeleMesure> = {};
  for (const [id, m] of Object.entries(manifeste.models))
    modeles[id] = { ...m.size, ...(m.seat === undefined ? {} : { seat: m.seat }) };
  const pose = path.join(paquet, 'donnees-src', 'pose');
  return {
    fiches,
    modeles,
    familles: valider(FamillesSchema, lireJson(path.join(pose, 'familles.json')), 'familles.json'),
    mesures: valider(MesuresSchema, lireJson(path.join(pose, 'mesures.json')), 'mesures.json'),
    poses: compterPoses(paquet, LIEU_COMPTE),
  };
}

// ---------------------------------------------------------------------------------------------
// Entrées

function arrondi(x: number): number {
  return Math.round(x * 1000) / 1000;
}

/**
 * L'assise que le rendu donne au personnage: celle de la fiche, sinon l'assise mesurée du modèle,
 * sinon son dessus et sa mi-profondeur (`decorSeats` de `rendu/lieu/decors-manifeste.ts`), sinon
 * la forme provisoire (0,9 m, `RENDER_SETTINGS.standIn`).
 */
export function assiseDe(
  fiche: FicheCatalogue,
  modele: ModeleMesure | undefined,
): CatalogueEntry['assise'] {
  const sit = fiche.assise;
  if (sit === null) return null;
  const mesuree =
    modele === undefined ? null : (modele.seat ?? { height: modele.h, front: modele.d / 2 });
  const hauteur = sit.height ?? mesuree?.height ?? PROVISOIRE.hauteur;
  const avant = sit.front ?? mesuree?.front ?? PROVISOIRE.avant;
  const source =
    sit.height !== undefined
      ? 'fiche'
      : modele === undefined
        ? 'provisoire'
        : modele.seat === undefined
          ? 'dessus'
          : 'modele';
  return { hauteur: arrondi(hauteur), avant: arrondi(avant), places: sit.places, source };
}

/** La forme provisoire d'un meuble sans modèle (`RENDER_SETTINGS.standIn`: 0,9 m, retrait 0,1 m). */
const PROVISOIRE = { hauteur: 0.9, avant: 0.4 } as const;

/** Une entrée du catalogue, sans ses constats. */
export function entreeDe(id: string, d: DonneesCatalogue): Omit<CatalogueEntry, 'constats'> {
  const fiche = d.fiches.get(id);
  if (fiche === undefined) throw new ErreurCatalogue(`meuble inconnu: « ${id} »`);
  const modele = d.modeles[fiche.modele];
  const regle = resoudrePose(fiche.pose, d.familles);
  return {
    type: id,
    nom: fiche.nom,
    famille: regle.famille,
    modele: fiche.modele,
    dims:
      modele === undefined
        ? null
        : { l: arrondi(modele.w), p: arrondi(modele.d), h: arrondi(modele.h) },
    emprise: { l: fiche.pose.w, p: fiche.pose.h },
    solide: fiche.pose.solid,
    deplacable: fiche.deplacable,
    briques: fiche.pose.briques,
    assise: assiseDe(fiche, modele),
    couchage: fiche.couchage,
    plateau:
      regle.plateau === null
        ? null
        : {
            hauteur: arrondi(regle.plateau.hauteur),
            largeur: arrondi(regle.plateau.largeur),
            profondeur: arrondi(regle.plateau.profondeur),
            decalage: arrondi(regle.plateau.decalage),
          },
    appui: regle.appui,
    usage: regle.usage === null ? null : [...regle.usage.cotes],
    degagement: { ...regle.degagement },
    haut: regle.haut,
    poses: d.poses.get(id) ?? 0,
  };
}

// ---------------------------------------------------------------------------------------------
// Contrôle des fiches

function m(x: number): string {
  return `${String(Math.round(x * 100) / 100).replace('.', ',')} m`;
}

function hors(x: number, plage: readonly [number, number]): boolean {
  return x < plage[0] || x > plage[1];
}

function plageTexte(plage: readonly [number, number]): string {
  return `${String(plage[0]).replace('.', ',')} à ${m(plage[1])}`;
}

/** Les constats d'une entrée, selon les plages de `mesures.json`. Pure. */
export function controlerEntree(
  e: Omit<CatalogueEntry, 'constats'>,
  mesures: MesuresFiches,
): CatalogueFinding[] {
  const out: CatalogueFinding[] = [];
  const dire = (regle: RegleFiche, message: string): void => {
    out.push({ regle, gravite: mesures.regles[regle].gravite, message });
  };
  const tol = mesures.tolerance;
  const famille = e.famille ?? '';
  const humain = (h: number): string =>
    `${String(Math.round((h / mesures.humain) * 100))} % d'un humain de ${m(mesures.humain)}`;
  const d = e.dims;
  if (d === null)
    dire(
      'sans-modele',
      `modèle « ${e.modele} » absent du manifeste des décors: forme provisoire en jeu${e.type.endsWith('-essai') ? ' (fiche d’essai)' : ''}`,
    );

  if (d !== null && !mesures.debordAdmis.includes(famille)) {
    const trop: string[] = [];
    if (d.l > e.emprise.l + tol) trop.push(`largeur ${m(d.l)} pour ${String(e.emprise.l)} case(s)`);
    if (d.p > e.emprise.p + tol)
      trop.push(`profondeur ${m(d.p)} pour ${String(e.emprise.p)} case(s)`);
    if (trop.length > 0)
      dire('deborde-emprise', `le modèle dépasse son emprise: ${trop.join(', ')}`);
  }
  if (d !== null && famille !== 'nature') {
    const vides: string[] = [];
    for (const [cote, modele, cases] of [
      ['largeur', d.l, e.emprise.l],
      ['profondeur', d.p, e.emprise.p],
    ] as const)
      if (cases >= 2 && modele / cases < mesures.remplissage)
        vides.push(
          `${cote} ${m(modele)} sur ${String(cases)} cases (${String(Math.round((modele / cases) * 100))} %)`,
        );
    if (vides.length > 0)
      dire('emprise-vide', `le modèle n'occupe pas son emprise: ${vides.join(', ')}`);
  }

  const assise = e.assise;
  if (assise !== null) {
    if (hors(assise.hauteur, [mesures.assise.min, mesures.assise.max]))
      dire(
        'assise-hauteur',
        `assise à ${m(assise.hauteur)} (${assise.source === 'dessus' ? 'le dessus du modèle, faute d’assise mesurée' : assise.source}), hors de ${plageTexte([mesures.assise.min, mesures.assise.max])}`,
      );
    if (d !== null) {
      const fautes: string[] = [];
      if (assise.hauteur > d.h + tol)
        fautes.push(`à ${m(assise.hauteur)} sur un modèle de ${m(d.h)}`);
      if (assise.avant > d.p / 2 + tol)
        fautes.push(
          `bord avant à ${m(assise.avant)} du milieu pour ${m(d.p / 2)} de demi-profondeur`,
        );
      const pas = e.emprise.l / assise.places;
      const bout = (e.emprise.l - pas) / 2;
      if (bout > d.l / 2 + tol)
        fautes.push(`places écartées de ${m(bout)} du milieu sur un modèle de ${m(d.l)} de large`);
      if (fautes.length > 0)
        dire('assise-hors-modele', `assise hors du modèle: ${fautes.join(', ')}`);
    }
    if (!mesures.famillesAssises.includes(famille))
      dire(
        'assise-famille',
        `brique « sit » sur un meuble de la famille « ${famille || 'aucune'} »: on s'assoit dessus à ${m(assise.hauteur)}`,
      );
  } else if (mesures.famillesAssises.includes(famille))
    dire(
      'siege-sans-assise',
      `famille « ${famille} » sans brique « sit »: on ne peut pas s'y asseoir`,
    );

  if (e.deplacable && mesures.famillesFixes.includes(famille))
    dire(
      'fixe-deplacable',
      `famille « ${famille} » réservée aux meubles que le joueur ne déplace pas, mais la fiche est « placeable »`,
    );

  const lit = mesures.famillesCouchage.includes(famille);
  if (e.couchage !== null && !lit)
    dire(
      'couchage-famille',
      `brique « sleep » sur un meuble de la famille « ${famille || 'aucune'} »`,
    );
  if (e.couchage === null && lit)
    dire('couchage-famille', `famille « ${famille} » sans brique « sleep »`);

  const p = e.plateau;
  if (p !== null && d !== null) {
    if (p.hauteur > d.h + tol)
      dire('plateau-trop-haut', `plateau à ${m(p.hauteur)} sur un modèle de ${m(d.h)}`);
    const trop: string[] = [];
    if (p.largeur > d.l + tol) trop.push(`largeur ${m(p.largeur)} pour ${m(d.l)}`);
    if (p.profondeur > d.p + tol) trop.push(`profondeur ${m(p.profondeur)} pour ${m(d.p)}`);
    if (trop.length > 0)
      dire('plateau-trop-grand', `plateau plus grand que le modèle: ${trop.join(', ')}`);
  }

  if (d !== null) {
    const long = Math.max(d.l, d.p);
    const larg = Math.min(d.l, d.p);
    const verifier = (
      regle: 'taille-famille' | 'taille-nom',
      plages: {
        readonly h?: readonly [number, number];
        readonly long?: readonly [number, number];
        readonly larg?: readonly [number, number];
      },
      quoi: string,
    ): void => {
      const fautes: string[] = [];
      if (plages.h !== undefined && hors(d.h, plages.h))
        fautes.push(`haut de ${m(d.h)} (${humain(d.h)}) pour ${plageTexte(plages.h)}`);
      if (plages.long !== undefined && hors(long, plages.long))
        fautes.push(`long de ${m(long)} pour ${plageTexte(plages.long)}`);
      if (plages.larg !== undefined && hors(larg, plages.larg))
        fautes.push(`large de ${m(larg)} pour ${plageTexte(plages.larg)}`);
      if (fautes.length > 0) dire(regle, `${quoi}: ${fautes.join(', ')}`);
    };
    const plagesFamille = Object.hasOwn(mesures.familles, famille)
      ? mesures.familles[famille]
      : undefined;
    if (plagesFamille !== undefined)
      verifier('taille-famille', plagesFamille, `famille « ${famille} »`);
    for (const mot of e.type.split('-')) {
      const nom = Object.hasOwn(mesures.noms, mot) ? mesures.noms[mot] : undefined;
      if (nom !== undefined) verifier('taille-nom', nom, `« ${mot} » (${nom.dit})`);
    }
    const dedans = !mesures.dehors.includes(famille);
    if (e.haut && d.h > mesures.porte)
      dire('haut-porte', `meuble haut de ${m(d.h)}, plus qu'une porte (${m(mesures.porte)})`);
    if (dedans && famille !== 'mural' && d.h > mesures.plafond)
      dire('sous-plafond', `haut de ${m(d.h)} pour un plafond à ${m(mesures.plafond)}`);
    if (!e.haut && dedans && !mesures.hautExempte.includes(famille) && d.h > mesures.seuilHaut)
      dire(
        'haut-non-declare',
        `haut de ${m(d.h)} (${humain(d.h)}) sans « tall »: le contrôle le laisse devant une fenêtre`,
      );
  }
  return out;
}

/** Le catalogue entier, dans l'ordre des familles de `familles.json`, puis par identifiant. */
export function entreesCatalogue(d: DonneesCatalogue): CatalogueEntry[] {
  const ordre = Object.keys(d.familles.familles);
  const rang = (famille: string | null): number => {
    const i = famille === null ? -1 : ordre.indexOf(famille);
    return i < 0 ? ordre.length : i;
  };
  return [...d.fiches.keys()]
    .map((id) => {
      const e = entreeDe(id, d);
      return { ...e, constats: controlerEntree(e, d.mesures) };
    })
    .sort((a, b) => rang(a.famille) - rang(b.famille) || a.type.localeCompare(b.type));
}

export interface Filtre {
  readonly famille?: string;
  readonly cherche?: string;
  readonly types?: readonly string[];
}

function sansAccents(text: string): string {
  return text.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
}

/** Les entrées retenues par un filtre; lève si un type demandé n'existe pas. */
export function filtrer(entrees: readonly CatalogueEntry[], f: Filtre): CatalogueEntry[] {
  if (f.types !== undefined) {
    const inconnus = f.types.filter((t) => !entrees.some((e) => e.type === t));
    if (inconnus.length > 0)
      throw new ErreurCatalogue(`meuble(s) inconnu(s): ${inconnus.join(', ')}`);
  }
  if (f.famille !== undefined && !entrees.some((e) => e.famille === f.famille))
    throw new ErreurCatalogue(
      `famille inconnue ou vide: « ${f.famille} » (${[...new Set(entrees.map((e) => e.famille ?? 'aucune'))].join(', ')})`,
    );
  const mot = f.cherche === undefined ? null : sansAccents(f.cherche);
  return entrees.filter(
    (e) =>
      (f.types === undefined || f.types.includes(e.type)) &&
      (f.famille === undefined || e.famille === f.famille) &&
      (mot === null ||
        sansAccents(`${e.type} ${e.nom} ${e.modele} ${e.famille ?? ''}`).includes(mot)),
  );
}

/**
 * Les planches, coupées en paquets de `par` meubles: une famille par planche, ou (`choix`: un tri
 * par mot ou par liste) les meubles retenus à la suite, toujours dans l'ordre des familles.
 */
export function planches(
  entrees: readonly CatalogueEntry[],
  par: number,
  choix: string | null = null,
): { readonly titre: string; readonly entrees: CatalogueEntry[] }[] {
  const groupes = new Map<string, CatalogueEntry[]>();
  for (const e of entrees) {
    const cle = choix ?? `Famille « ${e.famille ?? 'sans famille'} »`;
    groupes.set(cle, [...(groupes.get(cle) ?? []), e]);
  }
  const out: { titre: string; entrees: CatalogueEntry[] }[] = [];
  for (const [titre, liste] of groupes) {
    const parts = Math.ceil(liste.length / par);
    for (let i = 0; i < parts; i += 1)
      out.push({
        titre: `${titre}${parts > 1 ? ` (${String(i + 1)}/${String(parts)})` : ''}`,
        entrees: liste.slice(i * par, (i + 1) * par),
      });
  }
  return out;
}

// ---------------------------------------------------------------------------------------------
// Index et relevé

function nombre(x: number): string {
  return String(Math.round(x * 100) / 100).replace('.', ',');
}

function cotes(d: CatalogueEntry['dims']): string {
  return d === null ? 'sans modèle' : `${nombre(d.l)} x ${nombre(d.p)} x ${nombre(d.h)}`;
}

/** L'index cherchable du catalogue (Markdown). Pur: deux appels sur les mêmes données sont égaux. */
export function indexMarkdown(entrees: readonly CatalogueEntry[], lieu = LIEU_COMPTE): string {
  const lignes = [
    '# Catalogue des meubles de La Petite Ligne',
    '',
    `Index produit par \`pnpm atelier catalogue --index\` (dans \`games/la-petite-ligne-2\`): ne pas retoucher à la main, un test vérifie qu'il est à jour. Outil C2 de l'Atelier (\`docs/production/atelier.md\`). Planches à l'échelle: \`pnpm atelier catalogue --famille <famille>\`, une fiche: \`pnpm atelier catalogue --fiche <identifiant>\`.`,
    '',
    `- ${String(entrees.length)} fiches de \`donnees/commun/meubles/\`, rangées par famille de pose (\`donnees-src/pose/familles.json\`).`,
    '- Modèle: largeur le long de la façade x profondeur x hauteur, en mètres, mesurées sur le modèle livré (`assets/commun/decors/decors.json`).',
    '- Emprise: cases de 1 m déclarées par la fiche (largeur x profondeur), façade au sud.',
    `- Poses: exemplaires posés dans ${lieu === 'aubrune' ? 'Aubrune' : lieu} (carte, intérieurs, mobilier de départ des logements).`,
    '- Constats: nombre de constats du contrôle des fiches (`pnpm atelier catalogue --controle`).',
    '',
    '| Identifiant | Nom | Famille | Modèle (m) | Emprise | Briques | Poses | Constats |',
    '|---|---|---|---|---|---|---|---|',
  ];
  for (const e of entrees)
    lignes.push(
      `| \`${e.type}\` | ${e.nom.replace(/\|/g, '/')} | ${e.famille ?? 'aucune'} | ${cotes(e.dims)} | ${String(e.emprise.l)} x ${String(e.emprise.p)} | ${e.briques.join(', ') || '-'} | ${String(e.poses)} | ${String(e.constats.length)} |`,
    );
  return `${lignes.join('\n')}\n`;
}

export interface Bilan {
  readonly meubles: number;
  readonly erreurs: number;
  readonly alertes: number;
  readonly parRegle: Readonly<Record<string, number>>;
  /** Les meubles les plus faux d'abord (erreurs, puis alertes, puis poses). */
  readonly pires: readonly {
    readonly type: string;
    readonly erreurs: number;
    readonly alertes: number;
  }[];
}

export function bilan(entrees: readonly CatalogueEntry[]): Bilan {
  const parRegle: Record<string, number> = {};
  for (const id of REGLES_FICHES) parRegle[id] = 0;
  let erreurs = 0;
  let alertes = 0;
  for (const e of entrees)
    for (const c of e.constats) {
      parRegle[c.regle] = (parRegle[c.regle] ?? 0) + 1;
      if (c.gravite === 'erreur') erreurs += 1;
      else alertes += 1;
    }
  const pires = entrees
    .map((e) => ({
      type: e.type,
      erreurs: e.constats.filter((c) => c.gravite === 'erreur').length,
      alertes: e.constats.filter((c) => c.gravite === 'alerte').length,
      poses: e.poses,
    }))
    .filter((x) => x.erreurs + x.alertes > 0)
    .sort((a, b) => b.erreurs - a.erreurs || b.alertes - a.alertes || b.poses - a.poses)
    .map(({ type, erreurs: er, alertes: al }) => ({ type, erreurs: er, alertes: al }));
  return { meubles: entrees.length, erreurs, alertes, parRegle, pires };
}

/** Le relevé lisible à l'écran. */
export function texteControle(entrees: readonly CatalogueEntry[]): string {
  const b = bilan(entrees);
  const lignes = [
    `${String(b.meubles)} fiches: ${String(b.erreurs)} erreur(s), ${String(b.alertes)} alerte(s).`,
    `Par règle: ${REGLES_FICHES.filter((r) => (b.parRegle[r] ?? 0) > 0)
      .map((r) => `${r} ${String(b.parRegle[r] ?? 0)}`)
      .join(', ')}`,
  ];
  for (const e of entrees) {
    if (e.constats.length === 0) continue;
    lignes.push(
      '',
      `${e.type} (${e.nom}, famille ${e.famille ?? 'aucune'}, ${String(e.poses)} pose(s))`,
    );
    for (const c of e.constats) lignes.push(`  ${c.gravite} ${c.regle}: ${c.message}`);
  }
  return lignes.join('\n');
}

export const DEBUT_RELEVE =
  '<!-- relevé produit par pnpm atelier catalogue --releve: début (ne pas retoucher à la main) -->';
export const FIN_RELEVE = '<!-- relevé produit par pnpm atelier catalogue --releve: fin -->';

/** La partie produite du relevé (Markdown). */
export function releveMarkdown(entrees: readonly CatalogueEntry[], mesures: MesuresFiches): string {
  const b = bilan(entrees);
  const lignes = [
    `Relevé produit par \`pnpm atelier catalogue --releve\`: ${String(b.meubles)} fiches, **${String(b.erreurs)} erreurs**, **${String(b.alertes)} alertes**, sur ${String(b.pires.length)} meubles.`,
    '',
    '| Règle | Gravité | Constats | Ce qu’elle vérifie |',
    '|---|---|---|---|',
    ...REGLES_FICHES.map(
      (r) =>
        `| \`${r}\` | ${mesures.regles[r].gravite} | ${String(b.parRegle[r] ?? 0)} | ${mesures.regles[r].dit} |`,
    ),
    '',
    '## Par meuble (les plus faux d’abord)',
  ];
  const parType = new Map(entrees.map((e) => [e.type, e]));
  for (const p of b.pires) {
    const e = parType.get(p.type);
    if (e === undefined) continue;
    lignes.push(
      '',
      `### \`${e.type}\` (${e.nom})`,
      '',
      `Famille ${e.famille ?? 'aucune'}, modèle \`${e.modele}\` (${cotes(e.dims)}), emprise ${String(e.emprise.l)} x ${String(e.emprise.p)}, ${String(e.poses)} pose(s) dans Aubrune.`,
      '',
      ...e.constats.map((c) => `- ${c.gravite} \`${c.regle}\`: ${c.message}`),
    );
  }
  return lignes.join('\n');
}

/** Réécrit la partie produite d'un relevé existant (ou crée le document). Pure. */
export function remplacerReleve(avant: string | null, produit: string): string {
  const base =
    avant ??
    `# Contrôle des fiches de meubles: relevé\n\nRelevé de l'outil C2 de l'Atelier. Rien n'est corrigé ici.\n\n${DEBUT_RELEVE}\n${FIN_RELEVE}\n`;
  const debut = base.indexOf(DEBUT_RELEVE);
  const fin = base.indexOf(FIN_RELEVE);
  if (debut < 0 || fin < debut)
    throw new ErreurCatalogue('relevé: bornes de la partie produite introuvables');
  return `${base.slice(0, debut + DEBUT_RELEVE.length)}\n\n${produit}\n\n${base.slice(fin)}`;
}
