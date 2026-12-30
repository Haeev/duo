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
 * Le lieu entier contrôle aussi ses arbres du dehors (`controlerArbres`, réglages `ARBRES`), sur la
 * carte fabriquée en mémoire: un tronc sur une terre, ou sur un pavé où son pied tient; sur une
 * chaussée ou des rails, erreur. Le dehors n'a pas d'exception écrite au plan: rien ne s'accepte.
 */
import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { fabriquer } from './lieu/chaine.ts';
import { controlerLieu, jsonReleve, markdownReleve, texteReleve } from './lieu/releve-coherence.ts';
import { assisesDe, direEtages } from './lieu/etages.ts';
import { ErreurPlan } from './lieu/schema.ts';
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
  /** Modèles des arbres sur pied (souches, troncs couchés et grilles n'en sont pas). */
  modeles: [
    'apple-tree',
    'ash-tree',
    'birch-tree',
    'great-oak-tree',
    'linden-tree',
    'oak-tree',
  ] as readonly string[],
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
  ] as readonly string[],
  chaussee: ['route', 'rue', 'voie'] as readonly string[],
  murs: ['batiment', 'lisiere-mur', 'lisiere-grille'] as readonly string[],
  /** Côté du pied à tenir libre autour du tronc, sur un sol pavé (m). */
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

function surRails(carte: CarteArbres, x: number, y: number): string | null {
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
      if (Math.hypot(x - ax - t * (bx - ax), y - ay - t * (by - ay)) < ARBRES.demiVoie)
        return rail.id;
    }
  }
  return null;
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
  for (const [id, b] of Object.entries(carte.buildings ?? {})) {
    // Un quai est un bâtiment de la carte mais se marche: seul un sol de bâtiment fait un mur.
    if (croise(pied, b.rect) && nature(b.rect.x, b.rect.y) !== 'quai')
      touche.add(`le mur de « ${id} »`);
  }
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

export function controlerArbres(
  carte: CarteArbres,
  fiches: ReadonlyMap<string, FicheArbre>,
): DiagnosticArbre[] {
  const nature = natures(carte);
  const out: DiagnosticArbre[] = [];
  for (const o of carte.objects) {
    if (!ARBRES.modeles.includes(fiches.get(o.type)?.model ?? '')) continue;
    const { id, x, y } = o;
    const sol = nature(x, y);
    const rail = surRails(carte, x, y);
    if (rail !== null)
      out.push({ id, x, y, gravite: 'erreur', raison: `tronc sur les rails de « ${rail} »` });
    else if (ARBRES.chaussee.includes(sol))
      out.push({ id, x, y, gravite: 'erreur', raison: `tronc sur la chaussée (${sol})` });
    else if (!ARBRES.terre.includes(sol)) {
      const touche = gene(carte, fiches, nature, o);
      if (touche.length > 0)
        out.push({
          id,
          x,
          y,
          gravite: 'alerte',
          raison: `sur pavé (${sol}), son pied touche ${touche.join(', ')}`,
        });
    }
  }
  return out;
}

/** Les arbres d'un lieu, sur sa carte fabriquée en mémoire (rien n'est écrit). */
async function arbresDuLieu(lieu: string): Promise<DiagnosticArbre[]> {
  const fab = await fabriquer(lirePlan(dossierPlan(lieu)), chargerContexte(lieu));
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
  return controlerArbres(carte, fiches);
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
  if (args.includes('--json')) process.stdout.write(jsonReleve(releve));
  else dire(texteReleve(releve));
  const hautes = cible === undefined ? voiesHautes(lieu) : [];
  if (hautes.length > 0 && !args.includes('--json')) {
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
  if (relief.length > 0 && !args.includes('--json'))
    dire(['\nrelief en étages:', ...relief.map((ligne) => `  ${ligne}`)].join('\n'));
  const arbres = cible === undefined && !args.includes('--json') ? await arbresDuLieu(lieu) : [];
  if (cible === undefined && !args.includes('--json')) {
    const erreurs = arbres.filter((a) => a.gravite === 'erreur').length;
    dire(
      `\narbres du dehors: ${String(erreurs)} erreur(s), ${String(arbres.length - erreurs)} alerte(s)`,
    );
    for (const a of arbres)
      dire(
        `  ${a.gravite === 'erreur' ? 'ERREUR' : 'alerte'}  ${a.id} (${String(a.x)}; ${String(a.y)}): ${a.raison}`,
      );
  }
  if (args.includes('--releve')) {
    if (cible !== undefined)
      throw new ErreurPlan(['--releve porte sur le lieu entier: retire la cible']);
    process.stderr.write(`écrit: ${ecrireReleve(lieu, markdownReleve(releve))}\n`);
  }
  const erreurs =
    hautes.some((m) => !m.tenu) ||
    relief.some((ligne) => ligne.startsWith('ERREUR')) ||
    arbres.some((a) => a.gravite === 'erreur') ||
    releve.rapports.some((r) => r.diagnostics.some((d) => d.gravite === 'erreur'));
  // En JSON, ces mesures ne sont pas dans le relevé: leurs erreurs se disent à côté, sur la sortie d'erreur.
  if (args.includes('--json'))
    for (const ligne of erreursHorsJson(hautes, relief)) process.stderr.write(`${ligne}\n`);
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
