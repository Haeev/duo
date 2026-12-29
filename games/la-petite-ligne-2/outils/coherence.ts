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
 */
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { controlerLieu, jsonReleve, markdownReleve, texteReleve } from './lieu/releve-coherence.ts';
import { direEtages } from './lieu/etages.ts';
import { ErreurPlan } from './lieu/schema.ts';
import { chargerVoies, dossierPlan, lirePlan, PAQUET } from './lieu/source.ts';
import { direMesure, mesurerVoiesHautes, type MesureHaute } from './lieu/voies-hautes.ts';

const USAGE =
  'usage: pnpm coherence <lieu> [intérieur | dehors:<zone>] [--json] [--releve] [--strict]';
const OPTIONS = ['--json', '--releve', '--strict'];
/** Bornes de la partie du relevé que l'outil réécrit; le reste du document est écrit à la main. */
export const DEBUT =
  '<!-- relevé produit par pnpm coherence: début (ne pas retoucher à la main) -->';
export const FIN = '<!-- relevé produit par pnpm coherence: fin -->';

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

function main(args: readonly string[]): number {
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
  const { etages, lieu: fiche } = lirePlan(dossierPlan(lieu));
  const relief =
    cible !== undefined || etages === undefined
      ? []
      : direEtages(etages, fiche.taille.largeur, fiche.taille.hauteur);
  if (relief.length > 0 && !args.includes('--json'))
    dire(['\nrelief en étages:', ...relief.map((ligne) => `  ${ligne}`)].join('\n'));
  if (args.includes('--releve')) {
    if (cible !== undefined)
      throw new ErreurPlan(['--releve porte sur le lieu entier: retire la cible']);
    process.stderr.write(`écrit: ${ecrireReleve(lieu, markdownReleve(releve))}\n`);
  }
  const erreurs =
    hautes.some((m) => !m.tenu) ||
    relief.some((ligne) => ligne.startsWith('ERREUR')) ||
    releve.rapports.some((r) => r.diagnostics.some((d) => d.gravite === 'erreur'));
  return args.includes('--strict') && erreurs ? 1 : 0;
}

if (process.argv[1] !== undefined && fileURLToPath(import.meta.url) === process.argv[1]) {
  try {
    process.exitCode = main(process.argv.slice(2));
  } catch (error) {
    process.stderr.write(`${error instanceof Error ? error.message : String(error)}\n`);
    process.exitCode = 1;
  }
}
