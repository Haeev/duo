// Gestes des personnages: chaque clip nommé par les données (ressources, meubles, réglages des outils,
// du ramassage et des travaux) existe dans body.glb, et chaque geste part du repos et y revient pour
// s'enchaîner avec `idle`. Un geste ajouté aux données sans son clip fait échouer ce test.
// Clips: assets-src/personnages/gestes.py (relancer construire.sh).
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { HOUSING_TUNING } from '../../src/simulation/logement/reglages';
import { HARVEST_TUNING } from '../../src/simulation/outils/reglages';
import { gameContent } from '../aides';

const ROOT = join(__dirname, '..', '..');
const BODY = join(ROOT, 'assets', 'commun', 'personnages', 'body.glb');

interface Accessor {
  bufferView: number;
  byteOffset?: number;
  componentType: number;
  normalized?: boolean;
  count: number;
  type: string;
}
interface Gltf {
  nodes: { name: string }[];
  accessors: Accessor[];
  bufferViews: { byteOffset?: number }[];
  animations: {
    name: string;
    samplers: { input: number; output: number }[];
    channels: { sampler: number; target: { node: number; path: string } }[];
  }[];
}

function readGlb(path: string): { gltf: Gltf; bin: DataView } {
  const data = readFileSync(path);
  const jsonLength = data.readUInt32LE(12);
  const gltf = JSON.parse(data.subarray(20, 20 + jsonLength).toString('utf8')) as Gltf;
  const binStart = 20 + jsonLength + 8;
  const bin = new DataView(
    data.buffer,
    data.byteOffset + binStart,
    data.readUInt32LE(20 + jsonLength),
  );
  return { gltf, bin };
}

/** Valeurs d'un accesseur d'animation (flottants ou entiers normalisés), en tableau de n-uplets. */
function values(gltf: Gltf, bin: DataView, index: number): number[][] {
  const a = gltf.accessors[index];
  if (a === undefined) throw new Error(`accesseur ${index}`);
  const n = a.type === 'SCALAR' ? 1 : a.type === 'VEC3' ? 3 : 4;
  const start = (gltf.bufferViews[a.bufferView]?.byteOffset ?? 0) + (a.byteOffset ?? 0);
  const out: number[][] = [];
  for (let i = 0; i < a.count; i += 1) {
    const row: number[] = [];
    for (let k = 0; k < n; k += 1) {
      const j = i * n + k;
      if (a.componentType === 5126) row.push(bin.getFloat32(start + j * 4, true));
      else if (a.componentType === 5122)
        row.push(Math.max(-1, bin.getInt16(start + j * 2, true) / (a.normalized ? 32767 : 1)));
      else throw new Error(`type ${a.componentType} inattendu`);
    }
    out.push(row);
  }
  return out;
}

/** Tous les champs `clip` des fichiers de données (JSON, hors gabarits commentés). */
function dataClips(dir: string, out: Set<string>, skip: string | null = null): Set<string> {
  for (const name of readdirSync(dir)) {
    const path = join(dir, name);
    if (skip !== null && path.endsWith(skip)) continue;
    if (statSync(path).isDirectory()) dataClips(path, out, skip);
    else if (name.endsWith('.json')) {
      const visit = (v: unknown): void => {
        if (Array.isArray(v)) v.forEach(visit);
        else if (typeof v === 'object' && v !== null)
          for (const [k, x] of Object.entries(v)) {
            if (k === 'clip' && typeof x === 'string') out.add(x);
            else visit(x);
          }
      };
      visit(JSON.parse(readFileSync(path, 'utf8')));
    }
  }
  return out;
}

/** Clips des réglages des briques (ramasser, outils du potager, travaux de la maison). */
function brickSettingsClips(): Set<string> {
  return new Set([
    gameContent().settings.gestures.pickupClip,
    HARVEST_TUNING.till.clip,
    HARVEST_TUNING.sow.clip,
    HARVEST_TUNING.water.clip,
    HARVEST_TUNING.reap.clip,
    HOUSING_TUNING.workClip,
  ]);
}

function wantedClips(): Set<string> {
  const out = dataClips(join(ROOT, 'donnees'), new Set());
  for (const clip of brickSettingsClips()) out.add(clip);
  return out;
}

const { gltf, bin } = readGlb(BODY);
const clips = new Map(gltf.animations.map((a) => [a.name, a]));
const STUDIO = ['idle', 'walk', 'run', 'sit', 'carry'];
/** Clips des gestes d'activité, sauf ceux qui servent aussi à un geste de brique (repos à repos). */
const ACTIVITY_CLIPS = new Set(Object.values(gameContent().gestures).map((g) => g.clip));
const LOOPS = new Set(
  [...ACTIVITY_CLIPS].filter(
    (clip) =>
      !dataClips(join(ROOT, 'donnees'), new Set(), join('commun', 'gestes')).has(clip) &&
      !brickSettingsClips().has(clip),
  ),
);

/** Rotation de chaque os au premier ou au dernier instant d'un clip. */
function pose(name: string, at: 'first' | 'last'): Map<string, number[]> {
  const anim = clips.get(name);
  if (anim === undefined) throw new Error(name);
  const out = new Map<string, number[]>();
  for (const ch of anim.channels) {
    if (ch.target.path !== 'rotation') continue;
    const s = anim.samplers[ch.sampler];
    if (s === undefined) continue;
    const rows = values(gltf, bin, s.output);
    const row = at === 'first' ? rows[0] : rows[rows.length - 1];
    if (row !== undefined) out.set(gltf.nodes[ch.target.node]?.name ?? '?', row);
  }
  return out;
}

function angleDeg(a: number[], b: number[]): number {
  const dot = Math.abs(a.reduce((s, x, i) => s + x * (b[i] ?? 0), 0));
  return (2 * Math.acos(Math.min(1, dot)) * 180) / Math.PI;
}

describe('gestes des personnages (body.glb)', () => {
  it('chaque geste nommé par les données a son clip', () => {
    const wanted = wantedClips();
    expect(wanted.size).toBeGreaterThanOrEqual(8);
    const missing = [...wanted].filter((name) => !clips.has(name));
    expect(missing, `clips absents de body.glb: ${missing.join(', ')}`).toEqual([]);
  });

  it('garde les cinq clips du studio', () => {
    for (const name of STUDIO) expect(clips.has(name), name).toBe(true);
  });

  it('chaque geste dure 0,6 à 1,3 s, part du repos de idle et y revient', () => {
    const rest = pose('idle', 'first');
    for (const anim of gltf.animations) {
      if (STUDIO.includes(anim.name) || LOOPS.has(anim.name)) continue;
      const times = anim.samplers.flatMap((s) => values(gltf, bin, s.input).map((r) => r[0] ?? 0));
      const duration = Math.max(...times);
      expect(duration, anim.name).toBeGreaterThanOrEqual(0.59);
      expect(duration, anim.name).toBeLessThanOrEqual(1.3);
      for (const at of ['first', 'last'] as const)
        for (const [bone, q] of pose(anim.name, at)) {
          const r = rest.get(bone);
          if (r !== undefined) expect(angleDeg(q, r), `${anim.name} ${at} ${bone}`).toBeLessThan(2);
        }
    }
  });

  // Gestes d'activité (`commun/gestes/`, ACTIVITES de gestes.py): des boucles jouées tant que dure
  // l'activité, qui finissent sur leur première pose (pas le repos: le fondu y mène).
  it("chaque geste d'activité boucle: 0,6 à 2,5 s, dernière pose = première", () => {
    expect(LOOPS.size).toBeGreaterThanOrEqual(8);
    for (const name of LOOPS) {
      const anim = clips.get(name);
      expect(anim, `clip ${name} absent de body.glb`).toBeDefined();
      if (anim === undefined) continue;
      const times = anim.samplers.flatMap((s) => values(gltf, bin, s.input).map((r) => r[0] ?? 0));
      const duration = Math.max(...times);
      expect(duration, name).toBeGreaterThanOrEqual(0.59);
      expect(duration, name).toBeLessThanOrEqual(2.5);
      const first = pose(name, 'first');
      for (const [bone, q] of pose(name, 'last')) {
        const r = first.get(bone);
        if (r !== undefined) expect(angleDeg(q, r), `${name} ${bone}`).toBeLessThan(2);
      }
    }
  });
});
