// CA-13: le script `refonte_besoins_economie.py` relancé donne les tableaux de 4.4 et 4.6 du cahier.
// Le test relance vraiment le script (graine fixe, moins d'une seconde) et compare sa sortie aux
// chiffres lus dans le cahier des charges, pas à des copies: si l'un des deux change seul, il casse.
import { execFileSync, spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const SIMS = fileURLToPath(new URL('../../../../docs/jeux/jeu-1/simulations/', import.meta.url));
const CAHIER = readFileSync(
  fileURLToPath(new URL('../../../../docs/jeux/jeu-1/refonte/cahier-des-charges.md', import.meta.url)),
  'utf8',
);
const hasPython = spawnSync('python3', ['--version']).status === 0;

function runScript(): string {
  return execFileSync('python3', [`${SIMS}refonte_besoins_economie.py`], {
    encoding: 'utf8',
    timeout: 15_000,
  });
}

const output = hasPython ? runScript() : '';

/** Les jours de palier de la simulation, par profil de duo: `{ tranquille: { 'maison: cuisine': 11 } }`. */
function paliersDuScript(): Record<string, Record<string, number>> {
  const result: Record<string, Record<string, number>> = {};
  let profil = '';
  for (const line of output.split('\n')) {
    const head = /^duo (tranquille|médian|appliqué)/.exec(line);
    if (head?.[1] !== undefined) {
      profil = head[1];
      result[profil] = {};
    }
    const row = /^\s+jour\s+(\d+): (.+)$/.exec(line);
    if (row?.[1] !== undefined && row[2] !== undefined && profil !== '') {
      const palier = result[profil];
      if (palier !== undefined) palier[row[2].replace(/ \(quête\)$/, '')] = Number(row[1]);
    }
  }
  return result;
}

/** Le tableau « Palier atteint au jour de jeu » du cahier: ligne -> [tranquille, médian, appliqué]. */
function paliersDuCahier(): Record<string, number[]> {
  const start = CAHIER.indexOf('| Palier atteint au jour de jeu');
  const rows: Record<string, number[]> = {};
  for (const line of CAHIER.slice(start).split('\n').slice(2)) {
    if (!line.startsWith('|')) break;
    const [label, ...cells] = line.split('|').slice(1, -1).map((c) => c.trim());
    if (label !== undefined) rows[label] = cells.map(Number);
  }
  return rows;
}

/** Correspondance entre l'intitulé du cahier et celui du script. */
const LABELS: Record<string, string> = {
  'Sac de 6 pour chaque joueur': 'sac de 6, chaque joueur',
  Cuisine: 'maison: cuisine',
  '3 outils améliorés par joueur': '3 outils améliorés, chaque joueur',
  'Sac de 10 pour chaque joueur': 'sac de 10, chaque joueur',
  Chambre: 'maison: chambre',
  'Troisième pièce': 'maison: troisième pièce',
  Étage: 'maison: étage',
};
const PROFILS = ['tranquille', 'médian', 'appliqué'] as const;

function jours(labels: readonly string[]): { script: number[]; cahier: number[] } {
  const script = paliersDuScript();
  const cahier = paliersDuCahier();
  const out = { script: [] as number[], cahier: [] as number[] };
  for (const label of labels) {
    const key = LABELS[label];
    for (const [i, profil] of PROFILS.entries()) {
      out.script.push(script[profil]?.[key ?? ''] ?? Number.NaN);
      out.cahier.push(cahier[label]?.[i] ?? Number.NaN);
    }
  }
  return out;
}

describe.skipIf(!hasPython)('CA-13: refonte_besoins_economie.py contre le cahier', () => {
  it('4.4: la faim tombe à 0 en 50 min, le sommeil donne 52 puis 20 (cahier: 52 et 20)', () => {
    expect(output).toMatch(/faim à 0 en 50 min au repos/);
    expect(output).toMatch(/Sommeil après une journée de 30 min: 52; après un jour et une nuit blanche \(50 min\): 20\./);
    expect(CAHIER).toMatch(/de 100 à 0 en 50 minutes/);
    expect(CAHIER).toMatch(/52 après une journée, 20 après une journée et une nuit blanche/);
  });

  it('4.6: le revenu par journée de chaque équipement est celui du tableau', () => {
    const cahier = (label: string): string => {
      const m = new RegExp(`\\| ${label} \\| ([\\d,]+) \\|`).exec(CAHIER);
      return (m?.[1] ?? '').replace(',', '.');
    };
    const script = (label: string): string => {
      const m = new RegExp(`${label}\\s*:\\s+[\\d.]+ euros/min,\\s+([\\d.]+) euros/journée`).exec(output);
      return m?.[1] ?? '';
    };
    for (const label of [
      'sans sac, outils de base',
      'besace de 4',
      'sac de 6, outils améliorés',
      'sac de 10, outils améliorés',
    ]) {
      expect(script(label)).not.toBe('');
      expect(Number(script(label)), label).toBeCloseTo(Number(cahier(label)), 2);
    }
  });

  it('4.6: sac de 6, outils améliorés et sac de 10 sont atteints aux mêmes jours que le tableau', () => {
    const { script, cahier } = jours([
      'Sac de 6 pour chaque joueur',
      '3 outils améliorés par joueur',
      'Sac de 10 pour chaque joueur',
    ]);
    expect(script).toEqual(cahier);
  });

  // Les lignes de la maison et de la salle d'eau viennent d'`economie_aubrune.py` (modèle d'Aubrune), pas
  // de `refonte_besoins_economie.py`. Le test relance ce script, lit son tableau de l'ordre conseillé par
  // le jeu (cuisine, salle d'eau, chambre, troisième pièce, étage) et le compare au cahier. Réparé le
  // 2026-12-05: le script lit la salle d'eau de 120 € et vérifie le rayon tournant dans les données.
  describe('4.6: la maison, d\'après economie_aubrune.py', () => {
    const maison = hasPython ? runAubrune() : '';

    it('le script se lance, lit la salle d\'eau (120 €) et contrôle le rayon tournant', () => {
      expect(maison).toMatch(/\| Salle d'eau \| 120,00 € \|/);
      expect(maison).toMatch(/Rayons tournants: \d+ lignes dans \d+ commerces, .*: vérifié\./);
    });

    it('les jours des cinq pièces sont ceux du tableau du cahier', () => {
      const script = joursDeLaMaison(maison);
      const cahier = paliersDuCahier();
      const lignes: Record<string, string> = {
        cuisine: 'Cuisine',
        "salle d'eau": "Salle d'eau (120 €, ajoutée le 4 décembre)",
        chambre: 'Chambre',
        'troisième pièce': 'Troisième pièce',
        étage: 'Étage',
      };
      for (const [piece, label] of Object.entries(lignes)) {
        expect(script[piece], piece).toHaveLength(3);
        expect(script[piece], piece).toEqual(cahier[label]);
      }
    });

    it('les jours croissent pièce après pièce et la salle d\'eau tombe entre les jours 8 et 9 (médian)', () => {
      const script = joursDeLaMaison(maison);
      for (let i = 0; i < 3; i++) {
        const suite = ['cuisine', "salle d'eau", 'chambre', 'troisième pièce', 'étage'].map(
          (p) => script[p]?.[i] ?? Number.NaN,
        );
        expect([...suite].sort((a, b) => a - b)).toEqual(suite);
      }
      expect(script["salle d'eau"]?.[1]).toBeGreaterThanOrEqual(8);
      expect(script["salle d'eau"]?.[1]).toBeLessThanOrEqual(9);
    });
  });
});

function runAubrune(): string {
  return execFileSync('python3', ['-I', `${SIMS}economie_aubrune.py`], { encoding: 'utf8', timeout: 30_000 });
}

/** Le tableau « ordre conseillé » du script: pièce en minuscules -> [tranquille, médian, appliqué]. */
function joursDeLaMaison(sortie: string): Record<string, number[]> {
  const debut = sortie.indexOf('## Jours pour payer la maison, ordre conseillé');
  const result: Record<string, number[]> = {};
  for (const line of sortie.slice(debut).split('\n').slice(4)) {
    if (!line.startsWith('|')) break;
    const [nom, , , ...jours] = line.split('|').slice(1, -1).map((c) => c.trim());
    if (nom !== undefined) result[nom.toLowerCase()] = jours.map((j) => Number(j.replace('jour ', '')));
  }
  return result;
}
