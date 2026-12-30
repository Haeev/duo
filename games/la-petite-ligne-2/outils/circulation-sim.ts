/**
 * `pnpm circulation`: le simulateur des voitures d'Hautefonte (ADR 0026, amendement proposé). Aucun
 * code du jeu ne s'en sert: il dit, avant qu'on l'écrive, si les règles tiennent avec la vraie foule.
 *
 *   pnpm circulation                                une journée de 24 h, sans joueur
 *   pnpm circulation --jours 2 --graines 7,11,23    deux journées enchaînées, trois foules
 *   pnpm circulation --joueurs plantes              aucun, plantes, relais, marchent, parlent, occupes
 *   pnpm circulation --cas fige                     normal, fige (scène à 18 h), file (heure x 12)
 *   pnpm circulation --de 8 --duree 60              une heure de jeu, comme après un chargement à 8 h
 *   pnpm circulation --delais                       refait delais.json, si la foule ou un tour change
 */
import { parseArgs } from 'node:util';
import { installerCrochets } from './analyse/crochets.ts';

const { values } = parseArgs({
  options: {
    jours: { type: 'string', default: '1' },
    graines: { type: 'string', default: '7' },
    joueurs: { type: 'string', default: 'aucun' },
    cas: { type: 'string', default: 'normal' },
    heures: { type: 'string', default: '8,12,18,23' },
    de: { type: 'string', default: '5' },
    duree: { type: 'string' },
    delais: { type: 'boolean', default: false },
  },
});
const nombres = (nom: string, texte: string): number[] =>
  texte.split(',').map((t) => {
    const n = Number(t);
    if (!Number.isFinite(n) || n < 0) throw new Error(`--${nom}: des nombres, pas « ${t} »`);
    return n;
  });
installerCrochets();
const [{ simuler, ecrire, ecrireDelais }, { SORTES }] = await Promise.all([
  import('./circulation-sim/simuler.ts'),
  import('./circulation-sim/joueurs.ts'),
]);
if (values.delais) {
  process.stdout.write(`${await ecrireDelais()}\n`);
  process.exit(0);
}
const joueurs = SORTES.find((s) => s === values.joueurs);
if (joueurs === undefined) throw new Error(`--joueurs: ${SORTES.join(', ')}`);
const cas = (['normal', 'fige', 'file'] as const).find((c) => c === values.cas);
if (cas === undefined) throw new Error('--cas: normal, fige ou file');
const [jours = 1] = nombres('jours', values.jours);
const [de = 5] = nombres('de', values.de);
const heures = nombres('heures', values.heures);
const duree = values.duree === undefined ? {} : { duree: nombres('duree', values.duree)[0] ?? 60 };
for (const graine of nombres('graines', values.graines)) {
  const releve = await simuler({ jours, joueurs, heures, graine, cas, de: de * 60, ...duree });
  process.stdout.write(`${ecrire(releve)}\n\n`);
}
