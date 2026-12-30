// ADR 0031: le moteur d'un système de lieu arrive avec son lieu. Le budget du démarrage ne verrait
// pas le retour d'un petit moteur: ici, on suit les imports depuis `src/main.ts`. Et ce que ces
// systèmes ont à eux (modèles, sons) n'est pas demandé au lancement non plus.
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import { createAudioEngine, type AudioEngineOptions } from '../src/audio/moteur';
import { loadTables } from '../src/audio/table';
import { DecorModels } from '../src/rendu/lieu/decors';
import { DECOR_MANIFEST, decorFiles, LATE_DECORS } from '../src/rendu/lieu/decors-manifeste';
import { PLACE_SYSTEMS } from '../src/simulation/noyau/systemes-de-lieu';

const SRC = path.join(import.meta.dirname, '../src');

/** Ce que le démarrage lit d'un moteur, exprès: sa porte, qui est à bord, ses événements. */
const AT_STARTUP: Readonly<Record<string, readonly string[]>> = {
  tramway: ['porte.ts', 'places.ts', 'evenements.ts'],
  foule: ['porte.ts'],
  // Fichiers légers, déjà importés avant la porte: visée, geste et registre des briques, intentions,
  // événements, faits, repas, rapprochements. `moteur.ts`, `approche.ts` et `valider.ts` attendent le lieu.
  service: [
    'porte.ts',
    'briques.ts',
    'evenements.ts',
    'faits.ts',
    'intentions.ts',
    'lecture.ts',
    'offres.ts',
    'plats.ts',
    'primes.ts',
    'reglages.ts',
    'visee.ts',
  ],
};

/** Les fichiers importés pour de bon (ni types, ni `import()`), sans ceux de npm. */
function importsOf(file: string): string[] {
  const text = readFileSync(file, 'utf8');
  const out: string[] = [];
  const pattern = /^(?:import|export)\s+(?!type\b)([^;'"]*?\bfrom\s+)?['"](\.[^'"]+)['"]/gm;
  for (const [, names = '', target = ''] of text.matchAll(pattern)) {
    const braces = /^\{([\s\S]*)\}\s*from\s*$/.exec(names.trim());
    const listed = braces?.[1]
      ?.split(',')
      .map((name) => name.trim())
      .filter(Boolean);
    if (listed !== undefined && listed.length > 0 && listed.every((n) => n.startsWith('type ')))
      continue;
    const base = path.resolve(path.dirname(file), target);
    const found = [base, `${base}.ts`, path.join(base, 'index.ts')].find(
      (f) => f.endsWith('.ts') && existsSync(f),
    );
    if (found !== undefined) out.push(found);
  }
  return out;
}

function closure(start: string): Set<string> {
  const seen = new Set([start]);
  for (const file of seen) for (const next of importsOf(file)) seen.add(next);
  return seen;
}

describe('le démarrage sans les moteurs de lieu', () => {
  const startup = closure(path.join(SRC, 'main.ts'));

  it('suit vraiment le jeu: la simulation, l’interface et le rendu y sont', () => {
    for (const file of ['simulation/noyau/pas.ts', 'interface/index.ts', 'rendu/moteur.ts'])
      expect(startup, file).toContain(path.join(SRC, file));
  });

  it.each([...PLACE_SYSTEMS.keys()])('« %s »: rien de son moteur que sa porte', (id) => {
    const folder = path.join(SRC, 'simulation', id) + path.sep;
    const found = [...startup].filter((f) => f.startsWith(folder)).map((f) => path.basename(f));
    expect(found.sort()).toEqual([...(AT_STARTUP[id] ?? ['porte.ts'])].sort());
  });

  it('ni l’écran ni le rendu du tramway', () => {
    const late = [...startup].filter((f) => /\/(interface|rendu)\/tramway\//.test(f));
    expect(late.map((f) => path.relative(SRC, f)).sort()).toEqual([
      'interface/tramway/a-la-demande.ts',
      'rendu/tramway/emprunts.ts',
      'rendu/tramway/index.ts',
      'rendu/tramway/outils.ts',
    ]);
  });

  it('le lancement ne demande pas la rame; elle se demande en entrant dans la ville', async () => {
    const asked: string[] = [];
    const load = vi.fn((file: string) => {
      asked.push(file);
      return Promise.reject(new Error('pas de disque ici'));
    });
    const models = new DecorModels(DECOR_MANIFEST, load, Promise.resolve(), LATE_DECORS);
    await models.ready;
    expect(LATE_DECORS.size).toBeGreaterThan(0);
    for (const file of LATE_DECORS) expect(decorFiles(DECOR_MANIFEST)).toContain(file);
    expect(asked.filter((file) => LATE_DECORS.has(file))).toEqual([]);
    expect(asked.length).toBeGreaterThan(5);
    await models.need(LATE_DECORS);
    expect(asked.filter((file) => LATE_DECORS.has(file))).toEqual([...LATE_DECORS]);
    // La source du jeu passe bien cette liste.
    const source = readFileSync(path.join(SRC, 'rendu/lieu/decors.ts'), 'utf8');
    expect(source).toMatch(/gamePlaceBuildings\(\)\.ready,\s*LATE_DECORS,/);
  });

  it('chaque son du tram attend le système du tram', () => {
    const { sounds } = loadTables();
    const trams = Object.entries(sounds).filter(([id]) => id.startsWith('rue-tram-'));
    expect(trams.length).toBeGreaterThan(5);
    for (const [id, sound] of trams) expect(sound.system, id).toBe('tramway');
  });

  it('le son ne lit les fichiers du tram qu’une fois son moteur là', async () => {
    const door = PLACE_SYSTEMS.get('tramway');
    if (door === undefined) throw new Error('tramway');
    expect(door.now()).toBeNull();
    const asked: string[] = [];
    const node = (): unknown => ({
      connect: () => undefined,
      disconnect: () => undefined,
      gain: { value: 0, setTargetAtTime: () => undefined },
    });
    const engine = createAudioEngine({
      host: {
        context: { currentTime: 0, createGain: node } as unknown as BaseAudioContext,
        bus: () => node() as AudioNode,
      },
      view: {
        content: { places: {} },
        localIndex: () => 0,
        world: () => null,
        aim: () => null,
        onEvent: () => () => undefined,
      } as unknown as AudioEngineOptions['view'],
      tables: loadTables(),
      assetUrl: (file) => file,
      random: {} as AudioEngineOptions['random'],
      cameraYaw: () => 0,
      load: (url) => {
        asked.push(url);
        return Promise.resolve({ duration: 1, length: 1, numberOfChannels: 1 } as AudioBuffer);
      },
    });
    const files = new Set(
      Object.values(loadTables().sounds).flatMap((s) => (s.system === 'tramway' ? s.files : [])),
    );
    await engine.ready();
    engine.frame(1 / 60);
    expect(asked.length).toBeGreaterThan(20);
    expect(asked.filter((file) => files.has(file))).toEqual([]);
    await door.load();
    engine.frame(1 / 60);
    expect(new Set(asked.filter((file) => files.has(file)))).toEqual(files);
    engine.dispose();
  });
});
