/**
 * `node outils/faits-connus.ts`: les faits que le jeu peut écrire, en JSON sur la sortie
 * ({clé: [valeurs]}, `null` pour un compteur). C'est la source des faits du validateur des quêtes
 * (`collectFacts`: étapes, scènes, dialogues, événements, chantiers des logements, commerces),
 * lue par les contrôles Python du lieu pour ne pas en tenir une copie.
 */
import { installerCrochets } from './analyse/crochets.ts';

installerCrochets();
const { collectFacts } = await import('../src/simulation/quetes/valider.ts');
const { chargerContenu } = await import('./analyse/donnees.ts');
try {
  const out: Record<string, unknown[] | null> = {};
  for (const [key, values] of collectFacts(chargerContenu()))
    out[key] = values === null ? null : [...values];
  process.stdout.write(`${JSON.stringify(out)}\n`);
} catch (error) {
  // Données refusées par le chargeur du jeu (un fait inconnu dans une condition de carte, par exemple).
  process.stderr.write(`${error instanceof Error ? error.message : String(error)}\n`);
  process.exitCode = 1;
}
