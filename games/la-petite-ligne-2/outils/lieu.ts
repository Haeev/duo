/**
 * `pnpm lieu <id>`: refabrique un lieu depuis son plan en données (ADR 0024).
 *
 *   pnpm lieu aubrune                  valide le plan, calcule, fabrique `plan.json`, `carte.json` et
 *                                      les intérieurs de `donnees/lieux/aubrune/`, puis lance les contrôles
 *   pnpm lieu aubrune --verifier       n'écrit rien; code 1 si un fichier fabriqué changerait
 *   pnpm lieu aubrune --dessins        redessine aussi les plans et les tableaux des documents (lent)
 *   pnpm lieu aubrune --sans-controles saute les contrôles du lieu (`outils.controles` de son `lieu.json`)
 *   pnpm lieu aubrune --coherence [intérieur]  n'écrit rien: le relevé de cohérence des intérieurs
 *                                      (le même que `pnpm coherence aubrune`)
 *   pnpm lieu hautefonte --creer       crée le dossier de plan d'un lieu neuf depuis le gabarit
 *
 * La même chaîne sert à l'Atelier (`fabriquerLieu` et `enregistrer` de `lieu/chaine.ts`).
 */
import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { fabriquerLieu, type ResultatLieu } from './lieu/chaine.ts';
import { bilan, controlerLieu, texteReleve } from './lieu/releve-coherence.ts';
import { ErreurPlan } from './lieu/schema.ts';
import { creerPlan, dossierPlan, lirePlan, PAQUET } from './lieu/source.ts';

const USAGE =
  'usage: pnpm lieu <id> [--verifier] [--dessins] [--sans-controles]\n       pnpm lieu <id> --coherence [intérieur]\n       pnpm lieu <id> --creer';
const OPTIONS = ['--verifier', '--dessins', '--sans-controles', '--creer', '--coherence'];
/** Racine du dépôt: les scripts d'un lieu (`outils` de son `lieu.json`) s'écrivent depuis elle. */
const RACINE = path.join(PAQUET, '..', '..');

function dire(text: string): void {
  process.stdout.write(`${text}\n`);
}

/** Lance un script Python du lieu depuis la racine du dépôt; vrai s'il réussit. */
function lancer(script: string): boolean {
  dire(`\n> python3 -I ${script}`);
  const result = spawnSync('python3', ['-I', script], { cwd: RACINE, stdio: 'inherit' });
  return result.status === 0;
}

/**
 * Le bilan de cohérence des intérieurs (`lieu/coherence.ts`), en alertes: il informe et n'arrête
 * jamais la chaîne, même s'il ne peut pas tourner (règles de pose absentes ou fautives).
 */
function alerterCoherence(lieu: string, paquet: string): void {
  try {
    dire(`${bilan(controlerLieu(lieu, null, paquet))} (détail: pnpm coherence ${lieu})`);
  } catch (error) {
    dire(
      `cohérence des intérieurs non contrôlée: ${error instanceof Error ? error.message : String(error)}`,
    );
  }
}

/** Affiche le relevé de la fabrication et rend le nombre de fichiers qui changent. */
function relever(lieu: string, resultat: ResultatLieu, verifier: boolean): number {
  const { fabrication, changements, entiers, avis, ms } = resultat;
  const changes = changements.filter((c) => c.etat !== 'inchangé');
  // Plan fautif: rien n'est écrit, on dit seulement ce qui changerait.
  const ecrit = !verifier && fabrication.rapport.erreurs.length === 0;
  for (const c of changes)
    dire(`${ecrit ? 'écrit' : 'changerait'} (${c.etat}): donnees/lieux/${lieu}/${c.chemin}`);
  // La copie entière du studio: un lieu à lots n'a pas ses « pourquoi » ni ses pièces dans donnees/.
  const copies = entiers.filter((c) => c.etat !== 'inchangé');
  for (const c of copies)
    dire(`${ecrit ? 'écrit' : 'changerait'} (${c.etat}): .atelier/lieux/${lieu}/${c.chemin}`);
  if (avis !== null) dire(avis);
  const { rapport, durees } = fabrication;
  if (rapport.deplaces.length > 0)
    dire(`points déplacés d'une case pleine vers une case libre: ${rapport.deplaces.join(', ')}`);
  for (const note of rapport.plafonnes) dire(`immeuble plafonné: ${note}`);
  for (const [modele, ids] of rapport.manquants)
    dire(`modèle à créer « ${modele} »: ${ids.join(', ')}`);
  for (const erreur of rapport.erreurs) dire(`ERREUR: ${erreur}`);
  const etapes = Object.entries(durees)
    .map(([nom, duree]) => `${nom} ${duree}`)
    .join(', ');
  dire(
    `${lieu}: ${changements.length} fichiers fabriqués, ${changes.length} ${ecrit ? 'réécrits' : 'à réécrire'}, ${rapport.erreurs.length} erreur(s), en ${ms} ms (${etapes})`,
  );
  return changes.length + copies.length;
}

/** La commande, dans ce paquet; rend le code de sortie. */
export async function main(args: readonly string[], paquet: string = PAQUET): Promise<number> {
  const [lieu, cible] = args.filter((arg) => !arg.startsWith('--'));
  const inconnue = args.find((arg) => arg.startsWith('--') && !OPTIONS.includes(arg));
  if (lieu === undefined || inconnue !== undefined) {
    dire(inconnue === undefined ? USAGE : `option inconnue « ${inconnue} »\n${USAGE}`);
    return 1;
  }
  if (args.includes('--creer')) {
    for (const chemin of creerPlan(lieu, paquet))
      dire(`créé: donnees-src/lieux/${lieu}/plan/${chemin}`);
    dire(`Plan vide et valide. Remplis-le (donnees-src/README.md), puis: pnpm lieu ${lieu}`);
    return 0;
  }
  if (args.includes('--coherence')) {
    dire(texteReleve(controlerLieu(lieu, cible ?? null)));
    return 0;
  }
  const verifier = args.includes('--verifier');
  const resultat = await fabriquerLieu(lieu, { verifier, paquet });
  let fautes = resultat.fabrication.rapport.erreurs.length;
  let changes = relever(lieu, resultat, verifier);
  if (fautes > 0) return 1;
  alerterCoherence(lieu, paquet);

  const { outils } = lirePlan(dossierPlan(lieu, paquet)).lieu;
  if (outils.documents !== null) {
    // Proposition de pêche du level designer: à côté des documents du plan, hors du jeu.
    const file = path.join(RACINE, outils.documents, 'peche-lieu.json');
    const same = existsSync(file) && readFileSync(file, 'utf8') === resultat.fabrication.peche;
    if (!same) {
      changes += 1;
      dire(`${verifier ? 'changerait' : 'écrit'}: ${outils.documents}/peche-lieu.json`);
      if (!verifier) writeFileSync(file, resultat.fabrication.peche);
    }
  }
  if (!args.includes('--sans-controles'))
    for (const script of outils.controles) if (!lancer(script)) fautes += 1;
  if (args.includes('--dessins') && outils.dessins !== null && !lancer(outils.dessins)) fautes += 1;
  if (verifier && changes > 0)
    dire(`\n${changes} fichier(s) ne sont pas à jour: lance « pnpm lieu ${lieu} ».`);
  return fautes > 0 || (verifier && changes > 0) ? 1 : 0;
}

if (process.argv[1] !== undefined && fileURLToPath(import.meta.url) === process.argv[1]) {
  try {
    process.exitCode = await main(process.argv.slice(2));
  } catch (error) {
    process.stderr.write(
      `${error instanceof ErreurPlan || error instanceof Error ? error.message : String(error)}\n`,
    );
    process.exitCode = 1;
  }
}
