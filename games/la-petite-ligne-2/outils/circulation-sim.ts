/**
 * `pnpm circulation`: le simulateur des voitures d'Hautefonte (ADR 0026, amendement proposé). Aucun
 * code du jeu ne s'en sert: il dit, avant qu'on l'écrive, si les règles tiennent avec la vraie foule.
 *
 *   pnpm circulation                          une journée, à 8 h, 12 h, 18 h et 23 h
 *   pnpm circulation --jours 5                cinq journées
 *   pnpm circulation --joueurs plantes        deux joueurs qui se plantent sur les files
 *   pnpm circulation --joueurs occupes        les mêmes, en dialogue: on ne les écarte pas
 */
import { parseArgs } from 'node:util';
import { installerCrochets } from './analyse/crochets.ts';

const { values } = parseArgs({
  options: {
    jours: { type: 'string', default: '1' },
    joueurs: { type: 'string', default: 'aucun' },
    heures: { type: 'string', default: '8,12,18,23' },
  },
});
const { joueurs } = values;
const jours = Number(values.jours);
if (!Number.isInteger(jours) || jours < 1) throw new Error('--jours: un entier, 1 au moins');
if (joueurs !== 'aucun' && joueurs !== 'plantes' && joueurs !== 'occupes')
  throw new Error('--joueurs: aucun, plantes ou occupes');
installerCrochets();
const { simuler, ecrire } = await import('./circulation-sim/simuler.ts');
const releve = await simuler({ jours, joueurs, heures: values.heures.split(',').map(Number) });
process.stdout.write(`${ecrire(releve)}\n`);
