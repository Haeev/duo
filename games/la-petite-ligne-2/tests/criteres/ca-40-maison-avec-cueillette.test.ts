// CA-40 (cahier 0.5.4, question 71 du client: « Le cahier suit le jeu », et question 78: « le cahier
// prend le calcul plus juste (jour 20 et jour 32) »):
// avec la cueillette, la troisième pièce et l'étage se paient aux jours écrits au cahier. Le test
// relance le modèle d'Aubrune et lit les jours dans CA-40: un jour d'écart, et il rougit.
import { execFileSync, spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const JEU = new URL('../../../../docs/jeux/jeu-1/', import.meta.url);
const CAHIER = readFileSync(fileURLToPath(new URL('refonte/cahier-des-charges.md', JEU)), 'utf8');
const hasPython = spawnSync('python3', ['--version']).status === 0;

/** « aux jours 25, 20 et 19 » après ce mot, dans CA-40: [tranquille, médian, appliqué]. */
function joursDuCahier(piece: string): number[] {
  const critere = CAHIER.split('\n').find((line) => line.startsWith('- CA-40:')) ?? '';
  const jours = new RegExp(`${piece} aux jours (\\d+), (\\d+) et (\\d+)`).exec(critere);
  return jours === null ? [] : jours.slice(1).map(Number);
}

/** Ordre conseillé, colonnes « sans puis avec »: les jours avec la cueillette. */
function joursDuScript(sortie: string, piece: string): number[] {
  const titre = '## Jours pour payer la maison, ordre conseillé';
  const table = sortie.slice(sortie.indexOf(titre)).split('\n##')[0] ?? '';
  const ligne = table.split('\n').find((l) => l.startsWith(`| ${piece} |`)) ?? '';
  return [...ligne.matchAll(/\d+ puis (\d+)/g)].map((m) => Number(m[1]));
}

describe.skipIf(!hasPython)('CA-40: la maison avec la cueillette', () => {
  const sortie = hasPython
    ? execFileSync(
        'python3',
        ['-I', fileURLToPath(new URL('simulations/economie_aubrune.py', JEU)), '--avec-cueillette'],
        { encoding: 'utf8', timeout: 30_000 },
      )
    : '';

  it.each([
    ['troisième pièce', 'Troisième pièce'],
    ['étage', 'Étage'],
  ])('%s: les jours du script sont ceux du cahier', (mot, ligne) => {
    const script = joursDuScript(sortie, ligne);
    expect(script).toHaveLength(3);
    expect(joursDuCahier(mot)).toEqual(script);
  });
});
