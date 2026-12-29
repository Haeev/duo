// Les 25 clips d'avant le service de la brasserie ne bougent pas: `construire.sh` les refait tous à
// chaque geste ajouté, et un ancien geste changé en passant ne se verrait nulle part. L'empreinte
// couvre, canal par canal, l'os, la propriété, l'interpolation, les temps et les clés. Un clip changé
// exprès change ici d'empreinte, avec sa planche regardée; un clip nouveau n'a pas à s'y inscrire.
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';

const PRINTS: Readonly<Record<string, string>> = {
  run: '69faf2dc722eae6a7a1e39bb6abad22e',
  walk: '26c25cce4322c54ec98e45cbc0938f93',
  idle: '8f8e8ea051093bedc464316e5e387d3a',
  sit: '876683998b994e5ee747997520e6035d',
  carry: '3bfac8dda1dcdc3c69f9bcef1fac6fa0',
  pickup: 'b75fb65d76e6255bf6f5fb2b8c04a211',
  'pick-low': '7d03f72289a6540558d979a482005c9c',
  dig: '4789741a26a5d7442e8e6c6ea5543e6e',
  chop: 'b4185bdb0f47beb7c7e02ae3ee57c698',
  wash: 'accca58522767d7e9a5451543efd1d25',
  shake: '44812c36cb76ee11f39049e8f1c24c4e',
  reach: 'f7c0cbfa4da5c4738585ec42d49aa909',
  'reach-up': '5f4ebb8fa1147a0a411b5c8ca81160fc',
  sow: '87f9db8d13dc409e9f854e3f1ef2d16d',
  water: 'e26b0efdeb0aada4754d541843f86a8f',
  hammer: 'ae36e0e7c40e1f062f9704ca466291ef',
  'fish-wait': 'ef12338dcd21cf83129ce4858e4d3ba7',
  'fish-cast': 'cc9310216e967682f012ae56969af276',
  'fish-fight': '6a08f34073df9a4ea1e6bd8646b25e28',
  'fish-net': 'c2458542d5b16224134651f6e4ddde2d',
  'cook-stir': 'edc585961b5226e566cb14545c0e9d35',
  saw: '65077e8c0330f10b850a8c1e1a036ea4',
  'pump-lever': 'ede4871c7648c6b575f856f642e3870d',
  'play-wind': 'f72ad8c6539786fb84939943a5232a4e',
  pump: '46bc9184ab03da851152ef279412c1e4',
};

interface Gltf {
  nodes: { name: string }[];
  accessors: {
    bufferView: number;
    byteOffset?: number;
    componentType: number;
    count: number;
    type: string;
  }[];
  bufferViews: { byteOffset?: number }[];
  animations: {
    name: string;
    samplers: { input: number; output: number; interpolation?: string }[];
    channels: { sampler: number; target: { node: number; path: string } }[];
  }[];
}

const VALUES: Readonly<Record<string, number>> = { SCALAR: 1, VEC3: 3, VEC4: 4 };
const BYTES: Readonly<Record<number, number>> = { 5122: 2, 5126: 4 };

function prints(glb: Buffer): Record<string, string> {
  const length = glb.readUInt32LE(12);
  const gltf = JSON.parse(glb.subarray(20, 20 + length).toString('utf8')) as Gltf;
  const bin = glb.subarray(28 + length);
  const keys = (index: number): Buffer => {
    const a = gltf.accessors[index];
    const size =
      a === undefined ? Number.NaN : (VALUES[a.type] ?? NaN) * (BYTES[a.componentType] ?? NaN);
    if (a === undefined || Number.isNaN(size)) throw new Error(`accesseur ${String(index)}`);
    const start = (gltf.bufferViews[a.bufferView]?.byteOffset ?? 0) + (a.byteOffset ?? 0);
    return bin.subarray(start, start + size * a.count);
  };
  return Object.fromEntries(
    gltf.animations.map((clip) => {
      const hash = createHash('md5');
      for (const { sampler, target } of clip.channels) {
        const s = clip.samplers[sampler];
        if (s === undefined) throw new Error(clip.name);
        const bone = gltf.nodes[target.node]?.name ?? '?';
        hash.update(`${bone}${target.path}${s.interpolation ?? 'LINEAR'}`);
        hash.update(keys(s.input));
        hash.update(keys(s.output));
      }
      return [clip.name, hash.digest('hex')];
    }),
  );
}

const body = readFileSync(new URL('../../assets/commun/personnages/body.glb', import.meta.url));

it('aucun ancien clip de body.glb n’a bougé', () => {
  expect(prints(body)).toMatchObject(PRINTS);
});

it('une seule clé déplacée se voit', () => {
  const moved = Buffer.from(body);
  const last = moved.length - 1;
  moved.writeUInt8(moved.readUInt8(last) ^ 1, last);
  const before = Object.entries(prints(body));
  const after = prints(moved);
  expect(before.filter(([name, print]) => after[name] !== print)).toHaveLength(1);
});
