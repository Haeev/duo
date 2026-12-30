// Silences calculés par l'hôte (`simulation/ambiance/`), avant leur branchement: mêmes bornes que la
// régie, annoncés d'avance, et rien du navigateur dans ce que la simulation importe.
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { loadMusicTable } from '../src/audio/musique/table';
import type { WorldState } from '../src/etat/monde';
import { isCalm, type Calm } from '../src/audio/musique/calme';
import { CALM_AHEAD, HostCalm } from '../src/simulation/ambiance/index';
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

/** L'annonce de l'hôte à chaque pas; l'heure du jeu suit la session, et s'arrête après `stop` s. */
function announced(
  seed: number,
  day: number,
  from: number,
  seconds: number,
  stop = Infinity,
): Calm[] {
  const world = aubrune(day, from);
  const host = new HostCalm(table, content, seed);
  const line: Calm[] = [];
  for (let t = 0; t < seconds; t += DT) {
    world.minutes = (from + (Math.min(t, stop) * 60) / secondsPerHour) % 1440;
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
          const host = isCalm(line[i] ?? [], time);
          if (host) silent += DT;
          if (host !== isCalm(line[i - lag] ?? [], time)) apart += DT;
        }
        // Au moins deux silences de fête, de 40 s au plus court.
        expect(silent).toBeGreaterThanOrEqual(78);
        // Seule une soirée qui coupe un silence, ou un changement de rythme, se voit en retard.
        expect(apart, `graine ${String(seed)}`).toBeLessThanOrEqual(2 * 2);
      }
    },
  );

  it('annonce déjà prête dans les cinq premières secondes d’un lieu', () => {
    for (const seed of SEEDS) {
      const [first] = announced(seed, 3, 15 * 60, 1);
      expect(first).toHaveLength(CALM_AHEAD);
    }
  });

  it('dans le train, l’annonce est vide; elle vient en descendant', () => {
    const world = aubrune(3, 15 * 60);
    const host = new HostCalm(table, content, 3);
    world.common.phase = 'travel';
    for (let t = 0; t < 40; t += DT) expect(host.look(world, SESSION + t)).toEqual([]);
    world.common.phase = 'arrival';
    const calm = host.look(world, SESSION + 40);
    expect(calm).toHaveLength(CALM_AHEAD);
    const { arrivalHoldSeconds, arrivalPlaySeconds } = table.timing;
    expect(calm[0]?.[0]).toBeGreaterThanOrEqual(
      SESSION + 40 + arrivalHoldSeconds + arrivalPlaySeconds,
    );
  });

  it('après une pause, les silences passés comptent: pas de second silence à 21 h', () => {
    let seen = 0;
    for (const seed of SEEDS)
      for (const pause of [200, 330, 610]) {
        const world = aubrune(3, 20 * 60 + 58);
        const host = new HostCalm(table, content, seed);
        const T0 = SESSION + seed * 41;
        // Le duo joue depuis 19 h, s'arrête à 20 h 58, reprend, et passe 21 h.
        let t = 0;
        for (; t < 246; t += DT) {
          world.minutes = 19 * 60 + (t * 60) / secondsPerHour;
          host.look(world, T0 + t);
        }
        const held = host.look(world, T0 + t);
        const back = t + pause;
        const past = held.filter(([, to]) => to <= T0 + back).at(-1)?.[1];
        for (t = back; t < back + 20; t += DT) {
          world.minutes = 19 * 60 + ((246 + t - back) * 60) / secondsPerHour;
          const calm = host.look(world, T0 + t);
          const next = calm.find(([from]) => from >= T0 + back);
          if (past === undefined || next === undefined || isCalm(held, T0 + back)) continue;
          seen += 1;
          const [low] = table.pacings.rare?.playSeconds ?? [0];
          expect(
            next[0] - past,
            `graine ${String(seed)}, pause ${String(pause)}`,
          ).toBeGreaterThanOrEqual(low - 1);
        }
      }
    expect(seen).toBeGreaterThan(100);
  });

  it('rien n’a changé: la même annonce, sans réveiller la tranche', () => {
    const world = aubrune(3, 15 * 60);
    const host = new HostCalm(table, content, 3);
    const first = host.look(world, SESSION);
    for (let t = 0; t < 60; t += DT) expect(host.look(world, SESSION + t)).toBe(first);
  });

  it.each(DAYS)('%s: chaque silence tient ses bornes, à la seconde près', (_name, day, from) => {
    const low = Math.min(
      ...Object.values(table.pacings).map((p) => p?.quietSeconds[0] ?? Infinity),
    );
    const high = Math.max(...Object.values(table.pacings).map((p) => p?.quietSeconds[1] ?? 0));
    let long = 0;
    for (const seed of SEEDS)
      for (const [start, end] of announced(seed, day, from, 1300).flat()) {
        expect(end - start).toBeGreaterThanOrEqual(low - 1);
        expect(end - start).toBeLessThanOrEqual(high + 1);
        long += 1;
      }
    expect(long).toBeGreaterThan(SEEDS.length);
  });

  it.each([
    ['l’après-midi', 14 * 60],
    ['la nuit, au rythme le plus serré', 22 * 60],
  ])(
    'en pause %s, l’hôte ne fait plus un pas: l’annonce tient quinze minutes (IL01)',
    (_name, from) => {
      for (const seed of SEEDS) {
        const stopped = 400;
        const all = announced(seed, 3, from, stopped + 900, stopped);
        const held = all[stopped / DT] ?? [];
        let silent = 0;
        for (let t = stopped; t < stopped + 900; t += DT) {
          const time = SESSION + seed * 17 + t;
          const calm = isCalm(held, time);
          if (calm) silent += DT;
          // Les mêmes silences que si l'hôte avait continué, l'heure du jeu arrêtée.
          expect(calm, `graine ${String(seed)}, ${String(t)} s`).toBe(
            isCalm(all[t / DT] ?? [], time),
          );
        }
        expect(silent).toBeGreaterThan(100);
      }
    },
  );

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

  const IMPORT = /^(?:import|export)\s+(?!type\b)(?:([^;'"]*?)\bfrom\s+)?['"]([^'"]+)['"]/gm;
  const strip = (text: string): string =>
    text.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|\s)\/\/.*$/gm, '$1');
  const codeOf = (file: string): string => strip(readFileSync(path.join(SRC, file), 'utf8'));

  /** Ce qui est importé pour de bon (les types s'effacent), de proche en proche: fichiers et paquets. */
  function closure(start: string): { files: readonly string[]; packages: readonly string[] } {
    const seen = new Set([start]);
    const packages = new Set<string>();
    for (const file of seen) {
      const code = strip(readFileSync(file, 'utf8'));
      const targets = [...code.matchAll(IMPORT)].flatMap(([, names = '', target = '']) => {
        const listed = /^\{([\s\S]*)\}\s*$/.exec(names.trim())?.[1]?.split(',') ?? [];
        const kept = listed.map((name) => name.trim()).filter(Boolean);
        return kept.length > 0 && kept.every((name) => name.startsWith('type ')) ? [] : [target];
      });
      // Un moteur de lieu arrive avec lui (ADR 0031): on le suit aussi.
      targets.push(...[...code.matchAll(/\bimport\(\s*['"]([^'"]+)['"]/g)].map(([, t = '']) => t));
      for (const target of targets) {
        if (!target.startsWith('.')) {
          packages.add(target);
          continue;
        }
        const base = path.resolve(path.dirname(file), target);
        const found = [base, `${base}.ts`, path.join(base, 'index.ts')].find(
          (f) => /\.(?:ts|json)$/.test(f) && existsSync(f),
        );
        if (found === undefined) throw new Error(`${file}: import introuvable « ${target} »`);
        if (found.endsWith('.ts')) seen.add(found);
      }
    }
    return { files: [...seen].map((file) => path.relative(SRC, file)), packages: [...packages] };
  }
  const { files, packages } = closure(path.join(SRC, 'simulation/noyau/systemes.ts'));

  it('suit bien les imports jusqu’à la logique de la musique', () => {
    expect(files).toEqual(
      expect.arrayContaining(['audio/musique/calme.ts', 'audio/musique/rythme.ts']),
    );
  });

  it('ni moteur audio, ni rendu, ni interface', () => {
    // La table se lit chez l'hôte comme chez la régie: sa réparation et ses contrôles suivent.
    const PURE = [
      'reparation',
      ...['calme', 'choix', 'contenu', 'contexte', 'lancement', 'rythme', 'schemas'].map(
        (name) => `musique/${name}`,
      ),
      'musique/table',
      'musique/timbres',
    ];
    const sound = files.filter((file) => file.startsWith('audio/'));
    expect(sound.filter((f) => !PURE.some((name) => f === `audio/${name}.ts`))).toEqual([]);
    expect(files.filter((f) => /^(?:rendu|interface|entrees|plateforme)\//.test(f))).toEqual([]);
  });

  it('deux paquets seulement, ceux qui tournent dans Node', () => {
    expect([...packages].sort()).toEqual(['@duo/sdk/sim', 'valibot']);
  });

  /** Ce que le contrôle prendrait pour le navigateur, fichier par fichier, au mot et au nombre près. */
  const EXCEPTIONS: Readonly<
    Record<string, { readonly text: string; readonly times: number; readonly why: string }>
  > = {
    'simulation/tramway/porte.ts': {
      text: "import('./moteur')",
      times: 1,
      why: 'le moteur du tram arrive avec son lieu (ADR 0031)',
    },
    'simulation/foule/porte.ts': {
      text: "import('./moteur')",
      times: 1,
      why: 'celui de la foule aussi',
    },
    'simulation/service/porte.ts': {
      text: "import('./moteur')",
      times: 1,
      why: 'celui du service de restaurant aussi',
    },
    'simulation/tramway/paroles.ts': {
      text: 'window.',
      times: 3,
      why: 'une variable locale: la part du trajet où une réplique se dit',
    },
  };

  it('chaque exception vise un fichier vraiment atteint', () => {
    for (const file of Object.keys(EXCEPTIONS)) expect(files).toContain(file);
  });

  it('aucun fichier atteint, simulation comprise, ne touche au navigateur ni n’importe à la volée', () => {
    expect(files.length).toBeGreaterThan(15);
    for (const file of files) {
      const allowed = EXCEPTIONS[file];
      let code = codeOf(file);
      if (allowed !== undefined) {
        // Une exception qui ne sert plus se retire: elle cacherait la prochaine.
        expect(code.split(allowed.text).length - 1, file).toBe(allowed.times);
        code = code.replaceAll(allowed.text, '');
      }
      expect(code, file).not.toMatch(
        /\b(?:AudioContext|OfflineAudioContext|AudioNode|AudioBuffer|HTMLElement|localStorage|requestAnimationFrame|setTimeout|setInterval)\b|\b(?:document|navigator|window|performance|Math\.random|Date)\s*[.(]|\bfetch\(|\bimport\s*\(|\bimport\.meta\b/,
      );
      // À la racine d'un fichier: des déclarations, jamais un appel lancé pour son effet.
      expect(code, file).not.toMatch(/^(?:[a-zA-Z_$][\w$.]*\(|new |await |void )/m);
    }
  });
});
