/**
 * `pnpm coherence <lieu> [intérieur | dehors:<zone>]`: le contrôle de cohérence des intérieurs
 * d'un lieu (outil C1 de l'Atelier). Les meubles sont-ils posés avec sens: dos au mur, dégagement
 * devant, sièges tournés vers leur table, tout se rejoint à pied, la pièce a ce que sa fonction
 * attend ?
 *
 *   pnpm coherence aubrune                 les 20 intérieurs, relevé lisible
 *   pnpm coherence aubrune maison-rdc      un seul intérieur
 *   pnpm coherence aubrune dehors:bourg    le mobilier d'une zone du dehors
 *   pnpm coherence aubrune --json          le relevé en JSON (propositions et opérations comprises)
 *   pnpm coherence aubrune --releve        réécrit la partie produite du relevé des documents
 *                                          (`coherence-<lieu>.md` dans les documents du lieu)
 *   pnpm coherence aubrune --strict        code 1 s'il reste une erreur, ou des vitrines
 *                                          non jugées faute de manifeste (sinon toujours 0)
 *
 * Le lieu entier dit aussi les hauteurs de ses voies de tram (`lieu/voies-hautes.ts`).
 * Règles, gravités et réglages: `donnees-src/pose/regles.json`. Module: `lieu/coherence.ts`.
 *
 * Le lieu entier et une cible `dehors:<zone>` contrôlent aussi les arbres du dehors
 * (`controlerArbres`, réglages `ARBRES`), sur la carte fabriquée en mémoire, `--json` compris.
 * Règle `arbre` (erreur): tronc hors de la carte, dans l'annexe des intérieurs, dans l'eau, sur un
 * ouvrage ou des marches, dans une clôture, un muret, une palissade, un portillon, un bâtiment ou un
 * mur de soutènement, dans un repère du plan, sur une chaussée ou des rails. Règle `arbre-pied` (alerte): son pied mord l'un
 * d'eux ou un meuble. Règle `arbre-pave` (alerte): tronc ou pied sur le pavé sans grille d'arbre. Les essences sont les modèles de la famille
 * `arbre` du manifeste des décors. Une incohérence voulue s'accepte dans
 * `donnees-src/lieux/<lieu>/plan/dehors/exceptions.json`:
 * `{ "schema": 1, "exceptions": [{ "regle": "arbre", "sujet": "<id>", "place": [x, y],
 * "faute": "<texte du diagnostic>", "raison": "..." }] }`: elle ne vaut que pour cette règle, cet
 * arbre, à cette place et pour cette faute.
 *
 * Les mêmes cibles contrôlent les portes des bâtiments (`lieu/coherence-portes.ts`, réglage
 * `portes_dehors` de `regles.json`). Règle `porte-batiment` (alerte tant que les lieux ont des cas):
 * un objet au sol sur la case d'arrivée d'une porte ou devant elle. Avec elles, en alerte aussi
 * (`lieu/coherence-abords.ts`, réglage `abords_dehors`): `vitrine`, `debouche` (d'un passage
 * piéton), `axe-de-chemin` (là où il entre sur une place). Même fichier d'exceptions.
 */
import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import * as v from 'valibot';
import { LANDMARK_LOOKS } from '../src/rendu/lieu/reglages-files.ts';
import { fabriquer } from './lieu/chaine.ts';
import {
  controlerLieu,
  jsonReleve,
  markdownReleve,
  PREFIXE_DEHORS,
  texteReleve,
} from './lieu/releve-coherence.ts';
import { assisesDe, calculerEtages, direEtages } from './lieu/etages.ts';
import { ErreurPlan, ExceptionSchema, type PlanSource } from './lieu/schema.ts';
import { controlerAbords, REGLES_ABORDS, type Vitrage } from './lieu/coherence-abords.ts';
import { devanturesDeLaCarte, type Devantures } from './lieu/travees.ts';
import { vitrinesNonJugees, type NonJugees } from './lieu/vitrines-non-jugees.ts';
import type { DonneesPose } from './lieu/pose.ts';
import { controlerPortes, REGLE_PORTE, type PortePeinte } from './lieu/coherence-portes.ts';
import { chargerDonneesPose } from './lieu/source-pose.ts';
import {
  chargerContexte,
  chargerRues,
  chargerVoies,
  dossierPlan,
  lirePlan,
  PAQUET,
} from './lieu/source.ts';
import { direMesure, mesurerVoiesHautes, type MesureHaute } from './lieu/voies-hautes.ts';

const USAGE =
  'usage: pnpm coherence <lieu> [intérieur | dehors:<zone>] [--json] [--releve] [--strict]';
const OPTIONS = ['--json', '--releve', '--strict'];
/** Bornes de la partie du relevé que l'outil réécrit; le reste du document est écrit à la main. */
export const DEBUT =
  '<!-- relevé produit par pnpm coherence: début (ne pas retoucher à la main) -->';
export const FIN = '<!-- relevé produit par pnpm coherence: fin -->';

export const ARBRES = {
  /**
   * Les clôtures, murets, palissades et portillons posés en meuble: aucun tronc dedans, et leur
   * emprise est celle du modèle, pas les cases de la fiche. Liste provisoire: à remplacer par un
   * champ de la fiche du meuble quand il existera.
   */
  clotures: [
    'fence',
    'site-hoarding',
    'site-hoarding-posters',
    'low-stone-wall',
    'stone-wall-corner',
    'stone-wall-3',
    'stone-wall-5',
    'garden-gate',
    'garden-gate-double',
  ] as readonly string[],
  /** Ne gênent pas un pied: les fleurs, et tout modèle plus bas que `plat` (m), à fleur du sol. */
  fleurs: ['poppies'] as readonly string[],
  plat: 0.4,
  /** Sols peints qui se marchent: sur une plateforme, c'est le quai qui compte, pas eux. */
  sousQuai: ['route', 'rue', 'chemin', 'sentier', 'trottoir'] as readonly string[],
  /** La grille d'arbre est le pied lui-même: elle ne le gêne pas. */
  grilles: ['tree-grate'] as readonly string[],
  /** Natures où un tronc est chez lui. Toute nature qui n'est nulle part ici est un sol pavé. */
  terre: [
    'hors-jeu',
    'herbe',
    'champ',
    'chemin',
    'sentier',
    'lisiere',
    'labour',
    'pre',
    'verger',
    'cimetiere',
    'cour',
    'potager',
    'sous-bois',
    'friche-rocheuse',
    'herbe-rase',
    'friche',
    'prairie-humide',
    'lande',
    'galets',
    'vase',
    'greve',
    // Terre et herbe d'une pente (relief en étages).
    'talus',
  ] as readonly string[],
  chaussee: ['route', 'rue', 'voie'] as readonly string[],
  /** Natures où aucun tronc ne pousse, avec la chaussée. */
  interdits: {
    eau: 'dans l’eau',
    gue: 'dans l’eau',
    'gue-emporte': 'dans l’eau',
    ouvrage: 'sur un ouvrage',
    'passerelle-nue': 'sur un ouvrage',
    batiment: 'dans un bâtiment',
    annexe: 'dans l’annexe des intérieurs',
    'lisiere-cloture': 'dans une clôture',
    'lisiere-grille': 'dans une grille',
    'lisiere-mur': 'dans un mur',
    escalier: 'sur des marches',
  } as Readonly<Record<string, string>>,
  /**
   * Le pied: un carré de ce côté (m), centré sur le tronc (donc la moitié de part et d'autre); un
   * arbre dont la fiche dépasse une case a l'emprise de sa fiche. Sur terre comme sur pavé, il ne
   * mord ni chaussée, ni rails, ni mur, ni meuble. Ce n'est pas une distance.
   */
  pied: 0.8,
  /** Demi-largeur d'une voie ferrée, de part et d'autre de son tracé (m). */
  demiVoie: 0.75,
};

export interface FicheArbre {
  readonly model: string;
  readonly size: { readonly w: number; readonly h: number };
  readonly solid: boolean;
}

interface Rect {
  readonly x: number;
  readonly y: number;
  readonly w: number;
  readonly h: number;
}

/** Ce que la règle lit d'une carte fabriquée. */
export interface CarteArbres {
  readonly width: number;
  readonly height: number;
  readonly terrain?: { readonly legend: readonly string[]; readonly runs: readonly number[] };
  readonly rails?: readonly {
    readonly id: string;
    readonly points: readonly (readonly number[])[];
    readonly tunnel?: boolean;
  }[];
  /** Un bâtiment sans porte (`door: null`) est une plateforme: elle se marche. */
  readonly buildings?: Readonly<
    Record<string, { readonly rect: Rect; readonly door?: unknown; readonly form?: unknown }>
  >;
  /** Cases (y * largeur + x) d'un mur de soutènement, que la carte peint en `talus`. */
  readonly soutenements?: ReadonlySet<number>;
  /** Les repères du plan; ceux d'un modèle livré occupent le sol. */
  readonly landmarks?: Readonly<
    Record<string, { readonly x: number; readonly y: number; readonly kind?: string }>
  >;
  readonly objects: readonly {
    readonly id: string;
    readonly type: string;
    readonly x: number;
    readonly y: number;
    readonly rotation: number;
    /** Son porteur, quand il est posé sur un autre meuble. */
    readonly on?: unknown;
    /** Sa condition de présence. */
    readonly when?: unknown;
  }[];
}

export interface DiagnosticArbre {
  readonly regle: string;
  readonly id: string;
  readonly x: number;
  readonly y: number;
  readonly gravite: 'erreur' | 'alerte';
  readonly raison: string;
}

function natures(carte: CarteArbres): (x: number, y: number) => string {
  const { legend, runs } = carte.terrain ?? { legend: [], runs: [] };
  const cases = new Uint8Array(carte.width * carte.height);
  let at = 0;
  for (let i = 0; i + 1 < runs.length; i += 2) {
    cases.fill(runs[i] ?? 0, at, at + (runs[i + 1] ?? 0));
    at += runs[i + 1] ?? 0;
  }
  // Une plateforme passe avant un chemin ou une rue peints par-dessus; une grille, un mur ou
  // l'eau qu'elle porte restent.
  const quais = Object.values(carte.buildings ?? {}).filter((b) => b.door === null);
  return (x, y) => {
    if (x < 0 || y < 0 || x >= carte.width || y >= carte.height) return 'hors-jeu';
    const peint = legend[cases[Math.floor(y) * carte.width + Math.floor(x)] ?? 0] ?? 'hors-jeu';
    return ARBRES.sousQuai.includes(peint) && quais.some((q) => contient(q.rect, x, y))
      ? 'quai'
      : peint;
  };
}

function croise(a: Rect, b: Rect): boolean {
  return a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
}

/** Le point est dans l'emprise, bords nord et ouest compris. */
function contient(r: Rect, x: number, y: number): boolean {
  return x >= r.x && x < r.x + r.w && y >= r.y && y < r.y + r.h;
}

/** La voie ferrée dont l'emprise, élargie de `marge`, couvre ce point. */
function surRails(carte: CarteArbres, x: number, y: number, marge = 0): string | null {
  for (const rail of carte.rails ?? []) {
    if (rail.tunnel === true) continue;
    for (let i = 1; i < rail.points.length; i++) {
      const [ax = 0, ay = 0] = rail.points[i - 1] ?? [];
      const [bx = 0, by = 0] = rail.points[i] ?? [];
      const long = (bx - ax) ** 2 + (by - ay) ** 2;
      const t =
        long === 0
          ? 0
          : Math.max(0, Math.min(1, ((x - ax) * (bx - ax) + (y - ay) * (by - ay)) / long));
      if (Math.hypot(x - ax - t * (bx - ax), y - ay - t * (by - ay)) < ARBRES.demiVoie + marge)
        return rail.id;
    }
  }
  return null;
}

/** Les emprises qui font mur: les bâtiments, hors les plateformes. */
function murs(carte: CarteArbres): [string, Rect][] {
  return Object.entries(carte.buildings ?? {})
    .filter(([, b]) => b.door !== null)
    .map(([id, b]): [string, Rect] => [id, b.rect]);
}

function soutenu(carte: CarteArbres, x: number, y: number): boolean {
  return carte.soutenements?.has(Math.floor(y) * carte.width + Math.floor(x)) === true;
}

/** Le pied d'un arbre: le carré réglé, ou l'emprise de sa fiche quand elle dépasse une case. */
function piedDe(fiche: FicheArbre | undefined): Taille {
  return fiche !== undefined && (fiche.size.w > 1 || fiche.size.h > 1)
    ? fiche.size
    : { w: ARBRES.pied, h: ARBRES.pied };
}

/** L'emprise au sol d'un meuble posé: sa fiche, ou le modèle pour une clôture. */
function emprise(
  o: CarteArbres['objects'][number],
  fiche: FicheArbre,
  tailles: ReadonlyMap<string, Taille>,
): Rect {
  // Un meuble plein occupe ses cases; une clôture ou un mât, ce que son modèle occupe.
  const fin = ARBRES.clotures.includes(fiche.model) || !fiche.solid;
  const taille = (fin ? tailles.get(fiche.model) : undefined) ?? fiche.size;
  const tourne = o.rotation % 2 === 1;
  const w = tourne ? taille.h : taille.w;
  const h = tourne ? taille.w : taille.h;
  return { x: o.x - w / 2, y: o.y - h / 2, w, h };
}

/** À fleur du sol ou fleuri: un pied d'arbre n'en souffre pas. */
function sansGene(fiche: FicheArbre, tailles: ReadonlyMap<string, Taille>): boolean {
  const haut = tailles.get(fiche.model)?.haut;
  return (
    ARBRES.grilles.includes(fiche.model) ||
    ARBRES.fleurs.includes(fiche.model) ||
    (haut !== undefined && haut < ARBRES.plat)
  );
}

/**
 * L'emprise au sol d'un repère. Son cap se calcule au rendu: `coeur` est le carré qu'il couvre quel
 * que soit ce cap (petit côté du modèle), `tour` celui qu'il ne dépasse pas (grand côté).
 */
function reperes(
  carte: CarteArbres,
  tailles: ReadonlyMap<string, Taille>,
): { id: string; coeur: Rect; tour: Rect }[] {
  return Object.entries(carte.landmarks ?? {}).flatMap(([id, { x, y, kind }]) => {
    const taille = tailles.get(LANDMARK_LOOKS[kind ?? '']?.model ?? '');
    if (taille === undefined) return [];
    const carre = (cote: number): Rect => ({ x: x - cote / 2, y: y - cote / 2, w: cote, h: cote });
    return [
      { id, coeur: carre(Math.min(taille.w, taille.h)), tour: carre(Math.max(taille.w, taille.h)) },
    ];
  });
}

/** Ce que touche le pied d'un arbre; vide: il tient. */
function gene(
  carte: CarteArbres,
  fiches: ReadonlyMap<string, FicheArbre>,
  nature: (x: number, y: number) => string,
  arbre: CarteArbres['objects'][number],
  tailles: ReadonlyMap<string, Taille>,
): string[] {
  const { w, h } = piedDe(fiches.get(arbre.type));
  const pied = { x: arbre.x - w / 2, y: arbre.y - h / 2, w, h };
  const touche = new Set<string>();
  for (let j = Math.floor(pied.y + 1e-6); j < pied.y + pied.h - 1e-6; j++)
    for (let i = Math.floor(pied.x + 1e-6); i < pied.x + pied.w - 1e-6; i++) {
      // La case est jugée en son centre: son coin tombe sur le bord du voisin.
      const sol = nature(i + 0.5, j + 0.5);
      if (ARBRES.chaussee.includes(sol)) touche.add(`la chaussée (${sol})`);
      else if (ARBRES.interdits[sol] !== undefined)
        touche.add(`ce qui ne porte pas un arbre (${sol})`);
      else if (soutenu(carte, i, j)) touche.add('un mur de soutènement');
    }
  const rail = surRails(carte, arbre.x, arbre.y, Math.max(w, h) / 2);
  if (rail !== null) touche.add(`les rails de « ${rail} »`);
  for (const [id, b] of murs(carte)) if (croise(pied, b)) touche.add(`le mur de « ${id} »`);
  for (const r of reperes(carte, tailles))
    if (croise(pied, r.tour)) touche.add(`le repère « ${r.id} »`);
  for (const o of carte.objects) {
    if (o.id === arbre.id) continue;
    const fiche = fiches.get(o.type);
    if (fiche === undefined || sansGene(fiche, tailles)) continue;
    if (croise(pied, emprise(o, fiche, tailles))) touche.add(`le meuble « ${o.id} »`);
  }
  return [...touche];
}

/** Une taille au sol (m). */
export interface Taille {
  readonly w: number;
  readonly h: number;
  /** Hauteur du modèle, quand on la connaît. */
  readonly haut?: number;
}

function lireModeles(
  paquet: string,
): Readonly<
  Record<string, { family: string; stateOf?: unknown; size?: { w: number; d: number; h: number } }>
> {
  const file = path.join(paquet, 'assets', 'commun', 'decors', 'decors.json');
  return (JSON.parse(readFileSync(file, 'utf8')) as { models: ReturnType<typeof lireModeles> })
    .models;
}

/** Les essences: les modèles de la famille `arbre` du manifeste des décors, hors leurs états. */
export function lireEssences(paquet: string = PAQUET): ReadonlySet<string> {
  return new Set(
    Object.entries(lireModeles(paquet))
      .filter(([, m]) => m.family === 'arbre' && m.stateOf === undefined)
      .map(([id]) => id),
  );
}

/** La taille de chaque modèle (m), au manifeste: la fiche, elle, compte des cases. */
export function lireTailles(paquet: string = PAQUET): ReadonlyMap<string, Taille> {
  return new Map(
    Object.entries(lireModeles(paquet)).flatMap(([id, { size }]) =>
      size === undefined ? [] : [[id, { w: size.w, h: size.d, haut: size.h }] as const],
    ),
  );
}

export function controlerArbres(
  carte: CarteArbres,
  fiches: ReadonlyMap<string, FicheArbre>,
  essences: ReadonlySet<string> = lireEssences(),
  tailles: ReadonlyMap<string, Taille> = lireTailles(),
): DiagnosticArbre[] {
  const nature = natures(carte);
  const batis = murs(carte);
  const marques = reperes(carte, tailles);
  const out: DiagnosticArbre[] = [];
  for (const o of carte.objects) {
    if (!essences.has(fiches.get(o.type)?.model ?? '')) continue;
    const { id, x, y } = o;
    const signaler = (regle: string, gravite: DiagnosticArbre['gravite'], raison: string): void => {
      out.push({ regle, id, x, y, gravite, raison });
    };
    const mal = (raison: string): void => {
      signaler('arbre', 'erreur', raison);
    };
    const sol = nature(x, y);
    const rail = surRails(carte, x, y);
    const bati = batis.find(([, r]) => croise({ x, y, w: 0, h: 0 }, r));
    const interdit = ARBRES.interdits[sol];
    const repere = marques.find((r) => contient(r.coeur, x, y));
    const cloture = carte.objects.find((c) => {
      const fiche = fiches.get(c.type);
      return (
        fiche !== undefined &&
        ARBRES.clotures.includes(fiche.model) &&
        contient(emprise(c, fiche, tailles), x, y)
      );
    });
    if (x < 0 || y < 0 || x >= carte.width || y >= carte.height) mal('tronc hors de la carte');
    else if (rail !== null) mal(`tronc sur les rails de « ${rail} »`);
    else if (bati !== undefined) mal(`tronc dans le bâtiment « ${bati[0]} »`);
    else if (repere !== undefined) mal(`tronc dans le repère « ${repere.id} »`);
    else if (interdit !== undefined) mal(`tronc ${interdit} (${sol})`);
    else if (cloture !== undefined) mal(`tronc dans la clôture « ${cloture.id} »`);
    else if (soutenu(carte, x, y)) mal('tronc dans un mur de soutènement');
    else if (ARBRES.chaussee.includes(sol)) mal(`tronc sur la chaussée (${sol})`);
    else {
      const pave = !ARBRES.terre.includes(sol);
      const touche = gene(carte, fiches, nature, o, tailles);
      if (touche.length > 0)
        signaler(
          'arbre-pied',
          'alerte',
          `${pave ? 'sur pavé' : 'sur terre'} (${sol}), son pied touche ${touche.join(', ')}`,
        );
      // Décision tri-4: un pavé nu doit devenir une erreur. Il reste en alerte tant que le plan n'a
      // pas posé les grilles des arbres qui tombent. Un pied gêné ne le fait pas taire.
      const mordu = pave ? sol : paveSousLePied(nature, fiches.get(o.type), o);
      if (mordu !== null && !grillee(carte, fiches, tailles, o))
        signaler(
          'arbre-pave',
          'alerte',
          pave
            ? `sur pavé (${sol}), sans grille ni îlot de terre`
            : `pied à moitié sur le pavé (${mordu}), sans grille`,
        );
    }
  }
  return out;
}

/** Le premier sol pavé que mord le pied d'un tronc planté en terre; `null`: aucun. */
function paveSousLePied(
  nature: (x: number, y: number) => string,
  fiche: FicheArbre | undefined,
  { x, y }: { readonly x: number; readonly y: number },
): string | null {
  const { w, h } = piedDe(fiche);
  for (let j = Math.floor(y - h / 2 + 1e-6); j < y + h / 2 - 1e-6; j++)
    for (let i = Math.floor(x - w / 2 + 1e-6); i < x + w / 2 - 1e-6; i++) {
      const sol = nature(i + 0.5, j + 0.5);
      if (
        !ARBRES.terre.includes(sol) &&
        !ARBRES.chaussee.includes(sol) &&
        ARBRES.interdits[sol] === undefined
      )
        return sol;
    }
  return null;
}

/** Le pied entier tient dans la fonte d'une grille d'arbre. */
function grillee(
  carte: CarteArbres,
  fiches: ReadonlyMap<string, FicheArbre>,
  tailles: ReadonlyMap<string, Taille>,
  arbre: CarteArbres['objects'][number],
): boolean {
  const pied = piedDe(fiches.get(arbre.type));
  const tient = (ecart: number, fonte: number, cote: number): boolean =>
    Math.abs(ecart) <= (fonte - cote) / 2 + 1e-9;
  return carte.objects.some((o) => {
    const model = fiches.get(o.type)?.model ?? '';
    const fonte = ARBRES.grilles.includes(model) ? tailles.get(model) : undefined;
    return (
      fonte !== undefined &&
      tient(o.x - arbre.x, fonte.w, pied.w) &&
      tient(o.y - arbre.y, fonte.h, pied.h)
    );
  });
}

const ExceptionDehorsSchema = v.strictObject({
  ...ExceptionSchema.entries,
  /** Où était l'arbre quand on l'a voulu: déplacé, l'exception ne vaut plus. */
  place: v.tuple([v.number(), v.number()]),
  /** Le texte du diagnostic accepté: une autre faute n'est pas couverte. */
  faute: v.pipe(v.string(), v.minLength(1)),
});
export type ExceptionDehors = v.InferOutput<typeof ExceptionDehorsSchema>;

const ExceptionsDehorsSchema = v.strictObject({
  schema: v.literal(1),
  exceptions: v.array(ExceptionDehorsSchema),
});

/** Les incohérences voulues du dehors d'un lieu; pas de fichier: aucune. Lève `ErreurPlan`. */
export function lireExceptions(lieu: string, paquet: string = PAQUET): ExceptionDehors[] {
  const file = path.join(dossierPlan(lieu, paquet), 'dehors', 'exceptions.json');
  if (!existsSync(file)) return [];
  const lu = v.safeParse(ExceptionsDehorsSchema, JSON.parse(readFileSync(file, 'utf8')));
  if (!lu.success) throw new ErreurPlan(lu.issues.map((i) => `${file}: ${i.message}`));
  return lu.output.exceptions;
}

export interface ReleveArbres {
  readonly diagnostics: readonly DiagnosticArbre[];
  readonly acceptes: readonly (DiagnosticArbre & { readonly accepte: string })[];
}

/** Sépare les diagnostics acceptés au plan; une exception qui ne sert plus est une alerte. */
export function accepter(
  trouves: readonly DiagnosticArbre[],
  exceptions: readonly ExceptionDehors[],
): ReleveArbres {
  const diagnostics: DiagnosticArbre[] = [];
  const acceptes: (DiagnosticArbre & { accepte: string })[] = [];
  const vise = (e: ExceptionDehors, d: DiagnosticArbre): boolean =>
    e.regle === d.regle &&
    e.sujet === d.id &&
    e.place[0] === d.x &&
    e.place[1] === d.y &&
    e.faute === d.raison;
  for (const d of trouves) {
    const voulue = exceptions.find((e) => vise(e, d));
    if (voulue === undefined) diagnostics.push(d);
    else acceptes.push({ ...d, accepte: voulue.raison });
  }
  for (const e of exceptions)
    if (!trouves.some((d) => vise(e, d)))
      diagnostics.push({
        regle: e.regle,
        id: e.sujet,
        x: 0,
        y: 0,
        gravite: 'alerte',
        raison: `exception « ${e.regle} » qui ne sert plus: retire-la du plan`,
      });
  return { diagnostics, acceptes };
}

function dansPolygone(poly: readonly (readonly [number, number])[], x: number, y: number): boolean {
  let dedans = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, yi] = poly[i] ?? [0, 0];
    const [xj, yj] = poly[j] ?? [0, 0];
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) dedans = !dedans;
  }
  return dedans;
}

/** La carte d'un lieu fabriquée en mémoire (rien n'est écrit), ses murs de soutènement compris. */
export async function carteDuLieu(lieu: string): Promise<{
  readonly plan: ReturnType<typeof lirePlan>;
  readonly carte: CarteArbres;
  readonly fiches: ReadonlyMap<string, FicheArbre>;
}> {
  const plan = lirePlan(dossierPlan(lieu));
  const fab = await fabriquer(plan, chargerContexte(lieu));
  const carte = JSON.parse(fab.fichiers.get('carte.json') ?? '{}') as CarteArbres & {
    soutenements?: ReadonlySet<number>;
  };
  const dossier = path.join(PAQUET, 'donnees', 'commun', 'meubles');
  const fiches = new Map(
    readdirSync(dossier)
      .filter((f) => f.endsWith('.json'))
      .map((f) => {
        const fiche = JSON.parse(readFileSync(path.join(dossier, f), 'utf8')) as FicheArbre & {
          id: string;
        };
        return [fiche.id, fiche] as const;
      }),
  );
  if (plan.etages !== undefined) {
    const { natures: relief } = calculerEtages(
      plan.etages,
      carte.width,
      carte.height,
      plan.lieu.taille.hauteur,
      assisesDe(plan.batiments.batiments),
    );
    carte.soutenements = new Set(relief.flatMap((n, i) => (n === 'mur' ? [i] : [])));
  }
  return { plan, carte, fiches };
}

/**
 * Les arbres d'un lieu (ou d'une de ses zones). `arbres`: le nombre d'arbres contrôlés.
 */
export async function arbresDuLieu(
  lieu: string,
  zone: string | null = null,
  lue?: Awaited<ReturnType<typeof carteDuLieu>>,
): Promise<ReleveArbres & { readonly arbres: number }> {
  const { plan, carte, fiches } = lue ?? (await carteDuLieu(lieu));
  const essences = lireEssences();
  const poly = zone === null ? undefined : plan.zones.zones[zone]?.poly;
  const ici = (o: { x: number; y: number }): boolean =>
    poly === undefined || dansPolygone(poly, o.x, o.y);
  const arbres = carte.objects.filter((o) => essences.has(fiches.get(o.type)?.model ?? ''));
  const trouves = controlerArbres(carte, fiches, essences).filter(ici);
  // Une exception d'une autre zone n'est pas « inutile »: on ne garde que celles d'ici.
  const dehors = new Set(arbres.filter((o) => !ici(o)).map((o) => o.id));
  const exceptions = lireExceptions(lieu).filter(
    (e) => !REGLES_DEGAGEES.includes(e.regle) && !dehors.has(e.sujet),
  );
  return { ...accepter(trouves, exceptions), arbres: arbres.filter(ici).length };
}

/** Les règles qui gardent libres les portes et les abords, au dehors. */
const REGLES_DEGAGEES: readonly string[] = [REGLE_PORTE, ...REGLES_ABORDS];

const Vitre = v.object({
  x: v.number(),
  z: v.number(),
  nx: v.number(),
  nz: v.number(),
  largeur: v.number(),
  appui: v.number(),
  /** Baie d'un foyer (la forge): on y passe, ce n'est pas une vitre. */
  foyer: v.optional(v.literal(true)),
});
const VitragesSchema = v.object({
  batiments: v.record(
    v.string(),
    v.object({ fenetres: v.array(Vitre), lueurs: v.optional(v.array(Vitre)) }),
  ),
});

/** Les bâtiments du manifeste livré du lieu; `null`: il n'en a pas. */
function manifesteDuLieu(
  lieu: string,
  paquet: string,
): v.InferOutput<typeof VitragesSchema>['batiments'] | null {
  const file = path.join(paquet, 'assets', 'lieux', lieu, 'batiments', 'batiments.json');
  return existsSync(file)
    ? v.parse(VitragesSchema, JSON.parse(readFileSync(file, 'utf8'))).batiments
    : null;
}

/** Les ouvertures vitrées du rez-de-chaussée, au manifeste des bâtiments livrés du lieu. */
export function vitragesDuLieu(
  lieu: string,
  carte: CarteArbres,
  paquet: string = PAQUET,
): Vitrage[] {
  const batiments = manifesteDuLieu(lieu, paquet);
  if (batiments === null) return [];
  return Object.entries(batiments).flatMap(([batiment, { fenetres, lueurs }]) => {
    const rect = carte.buildings?.[batiment]?.rect;
    if (rect === undefined) return [];
    const [cx, cy] = [rect.x + rect.w / 2, rect.y + rect.h / 2];
    return [...fenetres, ...(lueurs ?? [])]
      .filter((o) => o.foyer !== true)
      .map(({ x, z, nx, nz, largeur, appui }) => ({
        batiment,
        x: cx + x,
        y: cy + z,
        nx,
        ny: nz,
        largeur,
        appui,
      }));
  });
}

/** Les devantures et les portes que le rendu peint sur les immeubles de ville. */
export async function facadesDuLieu(
  carte: CarteArbres,
  reglage: DonneesPose['regles']['abords_dehors']['devanture'],
): Promise<{
  readonly vitrages: readonly Vitrage[];
  readonly portes: readonly PortePeinte[];
  readonly sansTravees: Devantures['sansTravees'];
}> {
  // La carte sort de la chaîne, déjà validée par le schéma du jeu.
  const { pans, bandeau, sansTravees } = await devanturesDeLaCarte(
    carte as unknown as Parameters<typeof devanturesDeLaCarte>[0],
  );
  const vitrages: Vitrage[] = [];
  const portes: PortePeinte[] = [];
  for (const p of pans) {
    const longueur = Math.hypot(p.x1 - p.x0, p.y1 - p.y0);
    for (const { genre, milieu, largeur } of p.travees) {
      const place = {
        batiment: p.batiment,
        x: p.x0 + ((p.x1 - p.x0) * milieu) / longueur,
        y: p.y0 + ((p.y1 - p.y0) * milieu) / longueur,
      };
      const peinte = (o: { readonly largeur: number; readonly piedroits: number }): number =>
        Math.min(o.largeur, largeur - o.piedroits);
      const baie = p.sorte === 'commerce' ? null : reglage.baies[p.sorte];
      const vers = { ...place, nx: p.nx, ny: p.ny, peinte: true };
      if (genre === null)
        portes.push({
          ...place,
          largeur: peinte(baie?.porte ?? { largeur: reglage.porte, piedroits: reglage.piedroits }),
        });
      else if (baie !== null) vitrages.push({ ...vers, largeur: peinte(baie), appui: baie.appui });
      else
        vitrages.push({
          ...{ ...vers, largeur, appui: reglage.appui },
          ...{ enseigne: bandeau * p.rez, genre },
        });
    }
  }
  return { vitrages, portes, sansTravees };
}

/** Portes et abords d'une carte fabriquée, avant les exceptions du lieu. */
export async function controlerDegagements(
  carte: CarteArbres,
  fiches: ReadonlyMap<string, FicheArbre>,
  { lieu, mobilier }: Pick<PlanSource, 'lieu' | 'mobilier'>,
  paquet: string = PAQUET,
): Promise<DiagnosticArbre[]> {
  const donnees = chargerDonneesPose(paquet);
  const passage = chargerRues(paquet)?.passage;
  const facades = await facadesDuLieu(carte, donnees.regles.abords_dehors.devanture);
  return [
    ...controlerPortes(carte, donnees, largeursDesPortes(lieu.id, paquet), facades.portes),
    ...controlerAbords(carte, {
      donnees,
      fiches,
      tailles: lireTailles(paquet),
      vitrages: [...vitragesDuLieu(lieu.id, carte, paquet), ...facades.vitrages],
      ...(passage === undefined ? {} : { passage }),
      commerces: new Map(
        mobilier.meubles.flatMap((m) =>
          m.commerce === undefined ? [] : [[m.id, m.commerce] as const],
        ),
      ),
    }),
  ];
}

/** Les largeurs de porte que les fiches de bâtiment du lieu donnent (portail, porte charretière). */
export function largeursDesPortes(lieu: string, paquet: string = PAQUET): Map<string, number> {
  const dossier = path.join(paquet, 'donnees', 'lieux', lieu, 'batiments');
  const Fiche = v.object({ porte: v.optional(v.object({ largeur: v.optional(v.number()) })) });
  const noms = existsSync(dossier) ? readdirSync(dossier).filter((f) => f.endsWith('.json')) : [];
  return new Map(
    noms.flatMap((nom) => {
      const lu = v.parse(Fiche, JSON.parse(readFileSync(path.join(dossier, nom), 'utf8')));
      const largeur = lu.porte?.largeur;
      return largeur === undefined ? [] : [[nom.slice(0, -'.json'.length), largeur] as const];
    }),
  );
}

/** Ce qui gêne les portes des bâtiments et les autres abords d'un lieu (ou d'une de ses zones). */
export async function portesDuLieu(
  lieu: string,
  zone: string | null = null,
  lue?: Awaited<ReturnType<typeof carteDuLieu>>,
): Promise<ReleveArbres & { readonly nonJugees: NonJugees }> {
  const { plan, carte, fiches } = lue ?? (await carteDuLieu(lieu));
  const poly = zone === null ? undefined : plan.zones.zones[zone]?.poly;
  const ici = (o: { x: number; y: number }): boolean =>
    poly === undefined || dansPolygone(poly, o.x, o.y);
  const trouves = (await controlerDegagements(carte, fiches, plan)).filter(ici);
  const exceptions = lireExceptions(lieu).filter(
    (e) => REGLES_DEGAGEES.includes(e.regle) && ici({ x: e.place[0], y: e.place[1] }),
  );
  // Ce qui n'a pas été jugé se dit pour le lieu entier, même quand on n'en regarde qu'une zone.
  const manifeste = manifesteDuLieu(lieu, PAQUET);
  const { devanture } = chargerDonneesPose().regles.abords_dehors;
  const nonJugees = vitrinesNonJugees(
    carte,
    manifeste === null ? null : new Set(Object.keys(manifeste)),
    (await facadesDuLieu(carte, devanture)).sansTravees,
  );
  return { ...accepter(trouves, exceptions), nonJugees };
}

function compte(diagnostics: readonly DiagnosticArbre[]): { erreurs: number; alertes: number } {
  const erreurs = diagnostics.filter((d) => d.gravite === 'erreur').length;
  return { erreurs, alertes: diagnostics.length - erreurs };
}

export function texteArbres(
  { diagnostics, acceptes }: ReleveArbres,
  titre = 'arbres du dehors',
): string {
  const { erreurs, alertes } = compte(diagnostics);
  const ligne = (d: DiagnosticArbre): string =>
    `${d.regle}  ${d.id} (${String(d.x)}; ${String(d.y)}): ${d.raison}`;
  return [
    `\n${titre}: ${String(erreurs)} erreur(s), ${String(alertes)} alerte(s), ${String(acceptes.length)} exception(s) acceptée(s)`,
    ...diagnostics.map((d) => `  ${d.gravite === 'erreur' ? 'ERREUR' : 'alerte'}  ${ligne(d)}`),
    ...acceptes.map((d) => `  accepté ${ligne(d)} (raison: ${d.accepte})`),
  ].join('\n');
}

function dire(text: string): void {
  process.stdout.write(`${text}\n`);
}

/** Réécrit la partie produite du relevé des documents du lieu; rend son chemin. */
function ecrireReleve(lieu: string, markdown: string): string {
  const { outils } = lirePlan(dossierPlan(lieu)).lieu;
  if (outils.documents === null)
    throw new ErreurPlan([
      `lieu.json: « outils.documents » est vide, le relevé n'a pas de dossier`,
    ]);
  // Les documents du plan sont dans un sous-dossier de la refonte: le relevé se range à côté.
  const file = path.join(PAQUET, '..', '..', outils.documents, '..', `coherence-${lieu}.md`);
  const avant = existsSync(file)
    ? readFileSync(file, 'utf8')
    : `# Cohérence des intérieurs de ${lieu}\n\n${DEBUT}\n${FIN}\n`;
  const debut = avant.indexOf(DEBUT);
  const fin = avant.indexOf(FIN);
  if (debut < 0 || fin < debut)
    throw new ErreurPlan([`${file}: bornes du relevé produit introuvables`]);
  writeFileSync(
    file,
    `${avant.slice(0, debut + DEBUT.length)}\n\n${markdown}\n${avant.slice(fin)}`,
  );
  return file;
}

/** Les hauteurs des voies du tram (rampe, viaduc), quand le lieu en a: une ligne par mesure. */
function voiesHautes(lieu: string): MesureHaute[] {
  const regles = chargerVoies()?.hauteurs;
  return regles === undefined ? [] : mesurerVoiesHautes(lirePlan(dossierPlan(lieu)), regles);
}

/** Les erreurs que le relevé en JSON ne porte pas: voies en hauteur et relief en étages. */
export function erreursHorsJson(
  hautes: readonly MesureHaute[],
  relief: readonly string[],
): string[] {
  return [
    ...hautes.filter((m) => !m.tenu).map((m) => `ERREUR  voies en hauteur: ${direMesure(m)}`),
    ...relief
      .filter((ligne) => ligne.startsWith('ERREUR'))
      .map((ligne) => `ERREUR  relief en étages: ${ligne.slice('ERREUR'.length).trim()}`),
  ];
}

async function main(args: readonly string[]): Promise<number> {
  const [lieu, cible] = args.filter((arg) => !arg.startsWith('--'));
  const inconnue = args.find((arg) => arg.startsWith('--') && !OPTIONS.includes(arg));
  if (lieu === undefined || inconnue !== undefined) {
    dire(inconnue === undefined ? USAGE : `option inconnue « ${inconnue} »\n${USAGE}`);
    return 1;
  }
  const releve = controlerLieu(lieu, cible ?? null);
  const json = args.includes('--json');
  const zone =
    cible?.startsWith(PREFIXE_DEHORS) === true ? cible.slice(PREFIXE_DEHORS.length) : null;
  // Un intérieur seul n'a ni arbres ni porte de bâtiment.
  const lue = cible === undefined || zone !== null ? await carteDuLieu(lieu) : null;
  const arbres = lue === null ? null : await arbresDuLieu(lieu, zone, lue);
  const portes = lue === null ? null : await portesDuLieu(lieu, zone, lue);
  if (json) {
    const lu = JSON.parse(jsonReleve(releve)) as Record<string, unknown>;
    const tout =
      arbres === null || portes === null
        ? lu
        : {
            ...lu,
            arbres: { ...arbres, total: compte(arbres.diagnostics) },
            portes: { ...portes, total: compte(portes.diagnostics) },
          };
    process.stdout.write(`${JSON.stringify(tout, null, 1)}\n`);
  } else dire(texteReleve(releve));
  const hautes = cible === undefined ? voiesHautes(lieu) : [];
  if (hautes.length > 0 && !json) {
    dire('\nvoies en hauteur (m):');
    for (const m of hautes) dire(`  ${m.tenu ? 'tenu  ' : 'ERREUR'}  ${direMesure(m)}`);
  }
  const { etages, lieu: fiche, batiments } = lirePlan(dossierPlan(lieu));
  const relief =
    cible !== undefined || etages === undefined
      ? []
      : direEtages(
          etages,
          fiche.taille.largeur,
          fiche.taille.hauteur,
          assisesDe(batiments.batiments),
        );
  if (relief.length > 0 && !json)
    dire(['\nrelief en étages:', ...relief.map((ligne) => `  ${ligne}`)].join('\n'));
  if (arbres !== null && !json) dire(texteArbres(arbres));
  if (portes !== null && !json) {
    dire(texteArbres(portes, 'portes et abords'));
    for (const manque of portes.nonJugees.manques) dire(`  NON JUGÉ  ${manque}`);
    for (const dite of portes.nonJugees.dites) dire(`  à savoir  ${dite}`);
  }
  if (args.includes('--releve')) {
    if (cible !== undefined)
      throw new ErreurPlan(['--releve porte sur le lieu entier: retire la cible']);
    process.stderr.write(`écrit: ${ecrireReleve(lieu, markdownReleve(releve))}\n`);
  }
  const erreurs =
    hautes.some((m) => !m.tenu) ||
    relief.some((ligne) => ligne.startsWith('ERREUR')) ||
    arbres?.diagnostics.some((a) => a.gravite === 'erreur') === true ||
    portes?.diagnostics.some((p) => p.gravite === 'erreur') === true ||
    releve.rapports.some((r) => r.diagnostics.some((d) => d.gravite === 'erreur'));
  // En JSON, ces mesures ne sont pas dans le relevé: leurs erreurs se disent à côté, sur la sortie d'erreur.
  if (json) for (const ligne of erreursHorsJson(hautes, relief)) process.stderr.write(`${ligne}\n`);
  // Une règle qui n'a pas pu juger n'a pas dit que tout va bien: le mode strict échoue aussi.
  const nonJuge = (portes?.nonJugees.manques.length ?? 0) > 0;
  return args.includes('--strict') && (erreurs || nonJuge) ? 1 : 0;
}

if (process.argv[1] !== undefined && fileURLToPath(import.meta.url) === process.argv[1]) {
  try {
    process.exitCode = await main(process.argv.slice(2));
  } catch (error) {
    process.stderr.write(`${error instanceof Error ? error.message : String(error)}\n`);
    process.exitCode = 1;
  }
}
