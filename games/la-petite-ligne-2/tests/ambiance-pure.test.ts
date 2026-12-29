// Silences calculés par l'hôte (`simulation/ambiance/`), avant leur branchement: mêmes bornes que la
// régie, annoncés d'avance, et rien du navigateur dans ce que la simulation importe.
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { loadMusicTable } from '../src/audio/musique/table';
import type { WorldState } from '../src/etat/monde';
import { HostCalm, isCalm, type Calm } from '../src/simulation/ambiance/index';
import { gameContent, newSim } from './aides';

const content = gameContent();
const table = loadMusicTable();
const { secondsPerHour } = content.settings.clock;
const SESSION = 1_798_000_000;
const DT = 0.25;
const SEEDS = Array.from({ length: 30 }, (_, i) => i + 1);

function aubrune(day: number, minutes: number): WorldState {
  const { world } = newSim(content);
  Object.assign(world.common, { place: 'aubrune', phase: 'day', weather: 'clear', day });
  world.minutes = minutes;
  world.progress.memory['aubrune.acte3.fini'] = { v: true, by: 'duo', day: 1 };
  return world;
}

/** L'annonce de l'hôte à chaque pas, l'heure du jeu avançant avec la session. */
function announced(seed: number, day: number, from: number, seconds: number): (Calm | null)[] {
  const world = aubrune(day, from);
  const host = new HostCalm(table, content, seed);
  const line: (Calm | null)[] = [];
  for (let t = 0; t < seconds; t += DT) {
    world.minutes = (from + (t * 60) / secondsPerHour) % 1440;
    line.push(host.look(world, SESSION + seed * 17 + t));
  }
  return line;
}

const DAYS = [
  ['une fête', 13, 9 * 60],
  ['un soir puis la nuit', 3, 19 * 60],
] as const;

describe('silences annoncés par l’hôte', () => {
  it.each(DAYS)(
    '%s: une machine en retard de 2 s sur l’état se tait quand même à l’heure',
    (_name, day, from) => {
      const lag = 2 / DT;
      for (const seed of SEEDS) {
        const line = announced(seed, day, from, 1300);
        let [apart, silent] = [0, 0];
        for (let i = lag; i < line.length; i++) {
          const time = SESSION + seed * 17 + i * DT;
          const host = isCalm(line[i] ?? null, time);
          if (host) silent += DT;
          if (host !== isCalm(line[i - lag] ?? null, time)) apart += DT;
        }
        // Au moins deux silences de fête, de 40 s au plus court.
        expect(silent).toBeGreaterThanOrEqual(78);
        // Seule une soirée qui coupe un silence, ou un changement de rythme, se voit en retard.
        expect(apart, `graine ${String(seed)}`).toBeLessThanOrEqual(2 * 2);
      }
    },
  );

  it.each(DAYS)('%s: chaque silence tient ses bornes, à la seconde près', (_name, day, from) => {
    const low = Math.min(
      ...Object.values(table.pacings).map((p) => p?.quietSeconds[0] ?? Infinity),
    );
    const high = Math.max(...Object.values(table.pacings).map((p) => p?.quietSeconds[1] ?? 0));
    let long = 0;
    for (const seed of SEEDS)
      for (const calm of new Set(announced(seed, day, from, 1300).map((c) => JSON.stringify(c)))) {
        const window = JSON.parse(calm) as Calm | null;
        if (window === null) continue;
        expect(window[1] - window[0]).toBeGreaterThanOrEqual(low - 1);
        expect(window[1] - window[0]).toBeLessThanOrEqual(high + 1);
        long += 1;
      }
    expect(long).toBeGreaterThan(SEEDS.length);
  });

  it('les 60 premières secondes de musique sont garanties', () => {
    const { arrivalHoldSeconds, arrivalPlaySeconds } = table.timing;
    for (const seed of SEEDS)
      announced(seed, 3, 15 * 60, arrivalHoldSeconds + arrivalPlaySeconds).forEach((calm, i) => {
        expect(isCalm(calm, SESSION + seed * 17 + i * DT)).toBe(false);
      });
  });

  it('l’annonce change rarement: une fois par silence, pas à chaque pas', () => {
    const line = announced(4, 3, 19 * 60, 1300).map((c) => JSON.stringify(c));
    expect(line.filter((c, i) => i > 0 && c !== line[i - 1]).length).toBeLessThan(15);
  });
});

describe('ce que la simulation importe du son', () => {
  const SRC = path.join(import.meta.dirname, '../src');

  /** Les fichiers du jeu importés pour de bon (les types s'effacent), de proche en proche. */
  function closure(start: string): readonly string[] {
    const seen = new Set([start]);
    for (const file of seen) {
      const text = readFileSync(file, 'utf8');
      for (const [, target = ''] of text.matchAll(
        /^(?:import|export)\s+(?!type\b)(?:[^;'"]*?\bfrom\s+)?['"](\.[^'"]+)['"]/gm,
      )) {
        const base = path.resolve(path.dirname(file), target);
        const found = [base, `${base}.ts`, path.join(base, 'index.ts')].find(
          (f) => f.endsWith('.ts') && existsSync(f),
        );
        if (found !== undefined) seen.add(found);
      }
    }
    return [...seen].map((file) => path.relative(SRC, file));
  }
  const files = closure(path.join(SRC, 'simulation/ambiance/index.ts'));

  it('suit bien les imports jusqu’à la logique de la musique', () => {
    expect(files).toEqual(
      expect.arrayContaining(['audio/musique/calme.ts', 'audio/musique/rythme.ts']),
    );
  });

  it('ni moteur audio, ni rendu, ni interface', () => {
    const PURE = ['calme', 'choix', 'contexte', 'rythme', 'schemas'];
    const sound = files.filter((file) => file.startsWith('audio/'));
    expect(sound.filter((f) => !PURE.some((name) => f === `audio/musique/${name}.ts`))).toEqual([]);
    expect(files.filter((f) => /^(?:rendu|interface|entrees|plateforme)\//.test(f))).toEqual([]);
  });

  it('ni DOM, ni Web Audio, ni effet à l’import dans ces fichiers du son', () => {
    for (const file of files.filter((f) => /^(?:audio|simulation\/ambiance)\//.test(f))) {
      const code = readFileSync(path.join(SRC, file), 'utf8')
        .replace(/\/\*[\s\S]*?\*\//g, '')
        .replace(/\/\/.*$/gm, '');
      expect(code, file).not.toMatch(
        /\b(?:AudioContext|AudioNode|AudioBuffer|document|window|navigator|localStorage|fetch|requestAnimationFrame|performance|setTimeout|setInterval|Math\.random|Date)\b(?!:)/,
      );
      // À la racine d'un fichier: des déclarations, jamais un appel lancé pour son effet.
      expect(code, file).not.toMatch(/^(?:[a-zA-Z_$][\w$.]*\(|new |await |void )/m);
    }
  });
});
