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
 *   pnpm coherence aubrune --strict        code 1 s'il reste une erreur (sinon toujours 0)
 *
 * Le lieu entier dit aussi les hauteurs de ses voies de tram (`lieu/voies-hautes.ts`).
 * Règles, gravités et réglages: `donnees-src/pose/regles.json`. Module: `lieu/coherence.ts`.
 *
 * Le lieu entier et une cible `dehors:<zone>` contrôlent aussi les arbres du dehors
 * (`controlerArbres`, réglages `ARBRES`), sur la carte fabriquée en mémoire, `--json` compris:
 * un tronc dans l'eau, sur un ouvrage, dans un bâtiment, sur une chaussée ou des rails est une
 * erreur; sur un pavé, son pied gêné est une alerte. Les essences sont les modèles de la famille
 * `arbre` du manifeste des décors. Une incohérence voulue s'accepte dans
 * `donnees-src/lieux/<lieu>/plan/dehors/exceptions.json`:
 * `{ "schema": 1, "exceptions": [{ "regle": "arbre", "sujet": "<id>", "raison": "..." }] }`.
 */
import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import * as v from 'valibot';
import { fabriquer } from './lieu/chaine.ts';
import {
  controlerLieu,
  jsonReleve,
  markdownReleve,
  PREFIXE_DEHORS,
  texteReleve,
} from './lieu/releve-coherence.ts';
import { assisesDe, direEtages } from './lieu/etages.ts';
import { ErreurPlan, ExceptionSchema, type ExceptionCoherence } from './lieu/schema.ts';
import { chargerContexte, chargerVoies, dossierPlan, lirePlan, PAQUET } from './lieu/source.ts';
import { direMesure, mesurerVoiesHautes, type MesureHaute } from './lieu/voies-hautes.ts';

const USAGE =
  'usage: pnpm coherence <lieu> [intérieur | dehors:<zone>] [--json] [--releve] [--strict]';
const OPTIONS = ['--json', '--releve', '--strict'];
/** Bornes de la partie du relevé que l'outil réécrit; le reste du document est écrit à la main. */
export const DEBUT =
  '<!-- relevé produit par pnpm coherence: début (ne pas retoucher à la main) -->';
export const FIN = '<!-- relevé produit par pnpm coherence: fin -->';

export const ARBRES = {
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
    'lisiere-cloture',
    'annexe',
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
  murs: ['batiment', 'lisiere-mur', 'lisiere-grille'] as readonly string[],
  /** Natures où aucun tronc ne pousse, avec la chaussée. */
  interdits: {
    eau: 'dans l’eau',
    gue: 'dans l’eau',
    'gue-emporte': 'dans l’eau',
    ouvrage: 'sur un ouvrage',
    'passerelle-nue': 'sur un ouvrage',
    batiment: 'dans un bâtiment',
  } as Readonly<Record<string, string>>,
  /**
   * Le pied: un carré de ce côté (m), centré sur le tronc (donc la moitié de part et d'autre). Sur
   * un sol pavé, il ne mord ni chaussée, ni rails, ni mur, ni meuble. Ce n'est pas une distance.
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
  readonly buildings?: Readonly<Record<string, { readonly rect: Rect }>>;
  readonly objects: readonly {
    readonly id: string;
    readonly type: string;
    readonly x: number;
    readonly y: number;
    readonly rotation: number;
  }[];
}

export interface DiagnosticArbre {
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
  return (x, y) =>
    x < 0 || y < 0 || x >= carte.width || y >= carte.height
      ? 'hors-jeu'
      : (legend[cases[Math.floor(y) * carte.width + Math.floor(x)] ?? 0] ?? 'hors-jeu');
}

function croise(a: Rect, b: Rect): boolean {
  return a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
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

/** Les emprises qui font mur: un quai est un bâtiment de la carte, mais il se marche. */
function murs(carte: CarteArbres, nature: (x: number, y: number) => string): [string, Rect][] {
  return Object.entries(carte.buildings ?? {})
    .map(([id, b]): [string, Rect] => [id, b.rect])
    .filter(([, r]) => nature(r.x, r.y) !== 'quai');
}

/** Ce que touche le pied d'un arbre posé sur du pavé; vide: il tient. */
function gene(
  carte: CarteArbres,
  fiches: ReadonlyMap<string, FicheArbre>,
  nature: (x: number, y: number) => string,
  arbre: CarteArbres['objects'][number],
): string[] {
  const demi = ARBRES.pied / 2;
  const pied = { x: arbre.x - demi, y: arbre.y - demi, w: ARBRES.pied, h: ARBRES.pied };
  const touche = new Set<string>();
  for (let j = Math.floor(pied.y); j < pied.y + pied.h - 1e-6; j++)
    for (let i = Math.floor(pied.x); i < pied.x + pied.w - 1e-6; i++) {
      const sol = nature(i, j);
      if (ARBRES.chaussee.includes(sol)) touche.add(`la chaussée (${sol})`);
      else if (ARBRES.murs.includes(sol)) touche.add(`un mur (${sol})`);
    }
  const rail = surRails(carte, arbre.x, arbre.y, demi);
  if (rail !== null) touche.add(`les rails de « ${rail} »`);
  for (const [id, b] of murs(carte, nature)) if (croise(pied, b)) touche.add(`le mur de « ${id} »`);
  for (const o of carte.objects) {
    if (o.id === arbre.id) continue;
    const fiche = fiches.get(o.type);
    if (fiche === undefined || !fiche.solid || ARBRES.grilles.includes(fiche.model)) continue;
    const tourne = o.rotation % 2 === 1;
    const w = tourne ? fiche.size.h : fiche.size.w;
    const h = tourne ? fiche.size.w : fiche.size.h;
    if (croise(pied, { x: o.x - w / 2, y: o.y - h / 2, w, h })) touche.add(`le meuble « ${o.id} »`);
  }
  return [...touche];
}

/** Les essences: les modèles de la famille `arbre` du manifeste des décors, hors leurs états. */
export function lireEssences(paquet: string = PAQUET): ReadonlySet<string> {
  const file = path.join(paquet, 'assets', 'commun', 'decors', 'decors.json');
  const { models } = JSON.parse(readFileSync(file, 'utf8')) as {
    models: Record<string, { family: string; stateOf?: unknown }>;
  };
  return new Set(
    Object.entries(models)
      .filter(([, m]) => m.family === 'arbre' && m.stateOf === undefined)
      .map(([id]) => id),
  );
}

export function controlerArbres(
  carte: CarteArbres,
  fiches: ReadonlyMap<string, FicheArbre>,
  essences: ReadonlySet<string> = lireEssences(),
): DiagnosticArbre[] {
  const nature = natures(carte);
  const batis = murs(carte, nature);
  const out: DiagnosticArbre[] = [];
  for (const o of carte.objects) {
    if (!essences.has(fiches.get(o.type)?.model ?? '')) continue;
    const { id, x, y } = o;
    const signaler = (gravite: DiagnosticArbre['gravite'], raison: string): void => {
      out.push({ id, x, y, gravite, raison });
    };
    const sol = nature(x, y);
    const rail = surRails(carte, x, y);
    const bati = batis.find(([, r]) => croise({ x, y, w: 0, h: 0 }, r));
    const interdit = ARBRES.interdits[sol];
    if (rail !== null) signaler('erreur', `tronc sur les rails de « ${rail} »`);
    else if (bati !== undefined) signaler('erreur', `tronc dans le bâtiment « ${bati[0]} »`);
    else if (interdit !== undefined) signaler('erreur', `tronc ${interdit} (${sol})`);
    else if (ARBRES.chaussee.includes(sol)) signaler('erreur', `tronc sur la chaussée (${sol})`);
    else if (!ARBRES.terre.includes(sol)) {
      const touche = gene(carte, fiches, nature, o);
      if (touche.length > 0)
        signaler('alerte', `sur pavé (${sol}), son pied touche ${touche.join(', ')}`);
    }
  }
  return out;
}

const ExceptionsDehorsSchema = v.strictObject({
  schema: v.literal(1),
  exceptions: v.array(ExceptionSchema),
});

/** Les incohérences voulues du dehors d'un lieu; pas de fichier: aucune. Lève `ErreurPlan`. */
export function lireExceptions(lieu: string, paquet: string = PAQUET): ExceptionCoherence[] {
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
  exceptions: readonly ExceptionCoherence[],
): ReleveArbres {
  const diagnostics: DiagnosticArbre[] = [];
  const acceptes: (DiagnosticArbre & { accepte: string })[] = [];
  const voulues = exceptions.filter((e) => e.regle === 'arbre');
  for (const d of trouves) {
    const voulue = voulues.find((e) => e.sujet === d.id);
    if (voulue === undefined) diagnostics.push(d);
    else acceptes.push({ ...d, accepte: voulue.raison });
  }
  for (const e of voulues)
    if (!trouves.some((d) => d.id === e.sujet))
      diagnostics.push({
        id: e.sujet,
        x: 0,
        y: 0,
        gravite: 'alerte',
        raison: 'exception qui ne sert plus: retire-la du plan',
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

/**
 * Les arbres d'un lieu (ou d'une de ses zones), sur sa carte fabriquée en mémoire (rien n'est
 * écrit). `arbres`: le nombre d'arbres contrôlés.
 */
export async function arbresDuLieu(
  lieu: string,
  zone: string | null = null,
): Promise<ReleveArbres & { readonly arbres: number }> {
  const plan = lirePlan(dossierPlan(lieu));
  const fab = await fabriquer(plan, chargerContexte(lieu));
  const carte = JSON.parse(fab.fichiers.get('carte.json') ?? '{}') as CarteArbres;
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
  const essences = lireEssences();
  const poly = zone === null ? undefined : plan.zones.zones[zone]?.poly;
  const ici = (o: { x: number; y: number }): boolean =>
    poly === undefined || dansPolygone(poly, o.x, o.y);
  const arbres = carte.objects.filter((o) => essences.has(fiches.get(o.type)?.model ?? ''));
  const trouves = controlerArbres(carte, fiches, essences).filter(ici);
  // Une exception d'une autre zone n'est pas « inutile »: on ne garde que celles d'ici.
  const dehors = new Set(arbres.filter((o) => !ici(o)).map((o) => o.id));
  const exceptions = lireExceptions(lieu).filter((e) => !dehors.has(e.sujet));
  return { ...accepter(trouves, exceptions), arbres: arbres.filter(ici).length };
}

function compte(diagnostics: readonly DiagnosticArbre[]): { erreurs: number; alertes: number } {
  const erreurs = diagnostics.filter((d) => d.gravite === 'erreur').length;
  return { erreurs, alertes: diagnostics.length - erreurs };
}

function texteArbres({ diagnostics, acceptes }: ReleveArbres): string {
  const { erreurs, alertes } = compte(diagnostics);
  const ligne = (d: DiagnosticArbre): string =>
    `${d.id} (${String(d.x)}; ${String(d.y)}): ${d.raison}`;
  return [
    `\narbres du dehors: ${String(erreurs)} erreur(s), ${String(alertes)} alerte(s), ${String(acceptes.length)} exception(s) acceptée(s)`,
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
  // Un intérieur seul n'a pas d'arbres.
  const arbres = cible === undefined || zone !== null ? await arbresDuLieu(lieu, zone) : null;
  if (json) {
    const lu = JSON.parse(jsonReleve(releve)) as Record<string, unknown>;
    const tout =
      arbres === null ? lu : { ...lu, arbres: { ...arbres, total: compte(arbres.diagnostics) } };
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
  if (args.includes('--releve')) {
    if (cible !== undefined)
      throw new ErreurPlan(['--releve porte sur le lieu entier: retire la cible']);
    process.stderr.write(`écrit: ${ecrireReleve(lieu, markdownReleve(releve))}\n`);
  }
  const erreurs =
    hautes.some((m) => !m.tenu) ||
    relief.some((ligne) => ligne.startsWith('ERREUR')) ||
    arbres?.diagnostics.some((a) => a.gravite === 'erreur') === true ||
    releve.rapports.some((r) => r.diagnostics.some((d) => d.gravite === 'erreur'));
  // En JSON, ces mesures ne sont pas dans le relevé: leurs erreurs se disent à côté, sur la sortie d'erreur.
  if (json) for (const ligne of erreursHorsJson(hautes, relief)) process.stderr.write(`${ligne}\n`);
  return args.includes('--strict') && erreurs ? 1 : 0;
}

if (process.argv[1] !== undefined && fileURLToPath(import.meta.url) === process.argv[1]) {
  try {
    process.exitCode = await main(process.argv.slice(2));
  } catch (error) {
    process.stderr.write(`${error instanceof Error ? error.message : String(error)}\n`);
    process.exitCode = 1;
  }
}
