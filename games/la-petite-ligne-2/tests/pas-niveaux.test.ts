// Niveaux des pas (audit d'Aubrune, C74): d'un pas à l'autre et d'un sol à l'autre, aucun ne
// ressort. Relevé de `assets-src/son/controler.py` (sonie momentanée maximale) plus `volumeDb`.
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { loadTables } from '../src/audio/table';

const ROOT = join(import.meta.dirname, '..');
/** Écart admis (LU) entre deux variantes d'un même sol, puis entre les moyennes des sols. */
const VARIANTS_LU = 1;
const SURFACES_LU = 3;

const { sounds, tuning } = loadTables();
const steps = [...new Set(Object.values(tuning.steps.surfaces))].map((id) => {
  const def = sounds[id];
  if (def === undefined) throw new Error(`son absent: ${id}`);
  return { id, ...def };
});

const measured = new Map(
  readFileSync(join(ROOT, 'assets-src/son/mesures.csv'), 'utf8')
    .trim()
    .split('\n')
    .slice(1)
    .map((line) => {
      const cells = line.split(';');
      return [cells[0] ?? '', Number(cells[3])] as const;
    }),
);
const loudness = (file: string): number => measured.get(file) ?? Number.NaN;
const spread = (levels: readonly number[]): number => Math.max(...levels) - Math.min(...levels);
const mean = (levels: readonly number[]): number =>
  levels.reduce((sum, level) => sum + level, 0) / levels.length;

const ffmpeg = spawnSync('ffmpeg', ['-version']).status === 0;
if (!ffmpeg)
  process.stdout.write(
    'NIVEAUX DES PAS NON CONTRÔLÉS sur les fichiers: ffmpeg absent, seul le relevé mesures.csv est lu\n',
  );

describe('niveaux des pas', () => {
  it('couvrent les sept sols', () => {
    expect(steps.length).toBe(7);
  });

  it.each(steps)('$id: ses variantes sonnent au même niveau', ({ files }) => {
    expect(spread(files.map(loudness))).toBeLessThanOrEqual(VARIANTS_LU);
  });

  it("d'un sol à l'autre, la moyenne en jeu reste proche", () => {
    const inGame = steps.map(({ files, volumeDb }) => mean(files.map(loudness)) + volumeDb);
    expect(spread(inGame)).toBeLessThanOrEqual(SURFACES_LU);
  });

  it.runIf(ffmpeg)('le relevé est celui des fichiers livrés', () => {
    for (const file of steps.flatMap((s) => s.files)) {
      const { stderr } = spawnSync(
        'ffmpeg',
        [
          ...['-hide_banner', '-nostats', '-i', join(ROOT, 'assets/commun/son', file)],
          ...['-af', 'apad=pad_dur=1,ebur128=peak=true', '-f', 'null', '-'],
        ],
        { encoding: 'utf8' },
      );
      const levels = [...stderr.matchAll(/M:\s*(-?[\d.]+)/g)].map((m) => Number(m[1]));
      expect(Math.abs(Math.max(...levels) - loudness(file)), file).toBeLessThan(0.2);
    }
  });
});
