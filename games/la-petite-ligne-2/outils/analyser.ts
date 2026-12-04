/**
 * `pnpm analyser quetes <lieu> [suite]`: l'analyse statique des quêtes (outil E1 de l'Atelier).
 * Tout objet demandé s'obtient-il au moment où on le demande (saison, commerce, outil) ? Toute
 * cible s'atteint-elle ? Tout don a-t-il une place ? Sans jouer, en quelques secondes.
 *
 *   pnpm analyser quetes aubrune                     toutes les suites, relevé lisible
 *   pnpm analyser quetes aubrune le-train-de-5h12    une seule suite
 *   pnpm analyser quetes aubrune --json              le relevé en JSON
 *   pnpm analyser quetes aubrune --releve            réécrit la partie produite du relevé
 *                                                    (`docs/jeux/jeu-1/refonte/analyse-quetes-<lieu>.md`)
 *   pnpm analyser quetes aubrune --strict            code 1 s'il reste une erreur (sinon 0)
 *
 * Règles et gravités: `donnees-src/analyse/regles.json`. Module: `analyse/`.
 */
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { installerCrochets } from './analyse/crochets.ts';

const USAGE = 'usage: pnpm analyser quetes <lieu> [suite] [--json] [--releve] [--strict]';
const OPTIONS = ['--json', '--releve', '--strict'];
/** Bornes de la partie du relevé que l'outil réécrit; le reste du document est écrit à la main. */
export const DEBUT =
  '<!-- relevé produit par pnpm analyser quetes: début (ne pas retoucher à la main) -->';
export const FIN = '<!-- relevé produit par pnpm analyser quetes: fin -->';

function dire(text: string): void {
  process.stdout.write(`${text}\n`);
}

function ecrireReleve(paquet: string, lieu: string, markdown: string): string {
  const file = path.join(
    paquet,
    '..',
    '..',
    'docs',
    'jeux',
    'jeu-1',
    'refonte',
    `analyse-quetes-${lieu}.md`,
  );
  const avant = existsSync(file)
    ? readFileSync(file, 'utf8')
    : `# Analyse des quêtes de ${lieu}\n\n${DEBUT}\n${FIN}\n`;
  const debut = avant.indexOf(DEBUT);
  const fin = avant.indexOf(FIN);
  if (debut < 0 || fin < debut) throw new Error(`${file}: bornes du relevé produit introuvables`);
  writeFileSync(
    file,
    `${avant.slice(0, debut + DEBUT.length)}\n\n${markdown}\n\n${avant.slice(fin)}`,
  );
  return file;
}

async function main(args: readonly string[]): Promise<number> {
  const [sorte, lieu, quete] = args.filter((arg) => !arg.startsWith('--'));
  const inconnue = args.find((arg) => arg.startsWith('--') && !OPTIONS.includes(arg));
  if (sorte !== 'quetes' || lieu === undefined || inconnue !== undefined) {
    dire(inconnue === undefined ? USAGE : `option inconnue « ${inconnue} »\n${USAGE}`);
    return 1;
  }
  // Le code du jeu s'écrit pour Vite: les crochets le rendent lisible par Node, avant tout import.
  installerCrochets();
  const { PAQUET, chargerContenu, chargerReglages } = await import('./analyse/donnees.ts');
  const { analyserQuetes } = await import('./analyse/index.ts');
  const { jsonReleve, markdownReleve, texteReleve } = await import('./analyse/releve.ts');
  const releve = analyserQuetes(chargerContenu(), lieu, quete ?? null, chargerReglages());
  if (args.includes('--json')) process.stdout.write(jsonReleve(releve));
  else dire(texteReleve(releve));
  if (args.includes('--releve')) {
    if (quete !== undefined) throw new Error('--releve porte sur le lieu entier: retire la suite');
    process.stderr.write(`écrit: ${ecrireReleve(PAQUET, lieu, markdownReleve(releve))}\n`);
  }
  const erreurs = releve.constats.some((c) => c.gravite === 'erreur');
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
