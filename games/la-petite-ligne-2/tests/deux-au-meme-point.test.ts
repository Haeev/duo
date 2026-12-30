// Deux personnages ne s'arrêtent jamais sur la même place: deux habitants factices (le gabarit
// copié deux fois) ont le même poste à la même heure. L'écart se mesure dans l'état, puis à l'image
// (les vrais corps assemblés et animés du jeu). Test court, graine fixe.
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { Group, type Object3D, type SkinnedMesh, Vector3 } from 'three';
import { GLTFLoader, type GLTF } from 'three/addons/loaders/GLTFLoader.js';
import { describe, expect, it } from 'vitest';
import { loadContent, type Content } from '../src/donnees/charger';
import { loadCharacterLibrary } from '../src/rendu/personnages/chargement';
import { AssembledCharacters } from '../src/rendu/personnages/couche';
import { currentPlace } from '../src/reseau/tranches';
import { VILLAGERS } from '../src/simulation/habitants/reglages';
import { createWorld } from '../src/simulation/noyau/monde';
import { createSim, type Sim } from '../src/simulation/noyau/pas';
import { plan } from '../outils/nouveau';
import { wait } from './aides-l3';
import { dataFiles, MEMBERS, SEED } from './aides';

type Json = Record<string, unknown>;
const TEMPLATE_DIR = fileURLToPath(new URL('../donnees/_gabarits/', import.meta.url));
const TWINS = ['facteur', 'facteur-bis'] as const;

/** La gare d'essai et deux facteurs du gabarit, au même planning (donc aux mêmes postes). */
function twinsContent(): Content {
  const files = dataFiles() as Record<string, Json>;
  for (const id of TWINS)
    for (const file of plan(TEMPLATE_DIR, 'habitant', id, 'essai-gare'))
      files[file.path] = file.value;
  return loadContent(files);
}

function simAt(content: Content, minutes: number): Sim {
  const world = createWorld(content, SEED, MEMBERS);
  world.minutes = minutes;
  // Les joueurs près de la gare: les habitants vivent à pleine fréquence.
  world.players[0].body = { x: 17, y: 18, facing: 0, speed: 0 };
  world.players[1].body = { x: 23, y: 18, facing: 0, speed: 0 };
  return createSim(content, world);
}

/** Écart entre les deux facteurs (m). */
function gap(sim: Sim): number {
  const [a, b] = TWINS.map((id) => currentPlace(sim.world).villagers[id]?.body);
  if (a === undefined || b === undefined) throw new Error('facteur absent');
  return Math.hypot(a.x - b.x, a.y - b.y);
}

const MODELS = fileURLToPath(new URL('../assets/commun/personnages/', import.meta.url));

function parse(file: string): Promise<GLTF> {
  const data = readFileSync(MODELS + file);
  return new GLTFLoader().parseAsync(
    data.buffer.slice(data.byteOffset, data.byteOffset + data.byteLength),
    '',
  );
}

/** Étendue d'un personnage dessiné (m) le long d'une direction du sol, tous ses sommets animés. */
function drawnSpan(figure: Object3D, dir: { x: number; y: number }): { min: number; max: number } {
  const span = { min: Infinity, max: -Infinity };
  const at = new Vector3();
  figure.updateMatrixWorld(true);
  figure.traverseVisible((o) => {
    if ((o as Partial<SkinnedMesh>).isSkinnedMesh !== true) return;
    const mesh = o as SkinnedMesh;
    for (let i = 0; i < mesh.geometry.getAttribute('position').count; i += 1) {
      mesh.getVertexPosition(i, at).applyMatrix4(mesh.matrixWorld);
      const d = at.x * dir.x + at.z * dir.y;
      span.min = Math.min(span.min, d);
      span.max = Math.max(span.max, d);
    }
  });
  return span;
}

describe('deux personnages, une seule place', () => {
  const content = twinsContent();

  it('posés d’un coup à leur poste (reprise, heure avancée): l’un à côté de l’autre', () => {
    const sim = simAt(content, 11 * 60 + 30);
    wait(sim, 0.2);
    expect(gap(sim)).toBeGreaterThanOrEqual(VILLAGERS.radius * 2);
  });

  it('partis ensemble vers le même poste: le second s’arrête sur une place libre voisine', () => {
    const sim = simAt(content, 11 * 60 + 59);
    wait(sim, 0.2);
    // Midi: les deux marchent en même temps vers le même point de flânerie.
    sim.world.minutes = 12 * 60;
    wait(sim, 20);
    for (const id of TWINS)
      expect(currentPlace(sim.world).villagers[id]?.life).toMatchObject({
        activity: 'flaner',
        pose: 'stand',
      });
    expect(gap(sim)).toBeGreaterThanOrEqual(VILLAGERS.radius * 2);
  });

  it('repris d’une sauvegarde faite en pleine marche: aucun ne reste figé, chacun à sa place', () => {
    const sim = simAt(content, 11 * 60 + 30);
    wait(sim, 0.2);
    // Le second arrivait encore à pied quand la partie a été enregistrée (le trajet ne l'est pas).
    const walker = currentPlace(sim.world).villagers[TWINS[1]];
    if (walker?.life === undefined) throw new Error('facteur absent');
    walker.life.presence = 'arriving';
    walker.life.pose = 'walk';
    walker.body = { x: walker.body.x, y: walker.body.y - 6, facing: 0, speed: 1.4 };
    const saved = JSON.parse(JSON.stringify(sim.world)) as typeof sim.world;
    const resumed = createSim(content, saved);
    wait(resumed, 2);
    expect(currentPlace(resumed.world).villagers[TWINS[1]]?.life).toMatchObject({
      presence: 'here',
      pose: 'stand',
    });
    expect(gap(resumed)).toBeGreaterThanOrEqual(VILLAGERS.radius * 2);
  });

  it('à l’image: les deux corps dessinés sont séparés, l’un ne traverse pas l’autre', async () => {
    const library = await loadCharacterLibrary(content.catalogue, content.morphologies, parse);
    const sim = simAt(content, 11 * 60 + 30);
    wait(sim, 0.2);
    const root = new Group();
    const layer = new AssembledCharacters(
      { root, playerColors: ['#d9654f', '#4f8fd9'] },
      { content, onEvent: () => () => undefined },
      library,
    );
    const [a, b] = TWINS.map((id) => currentPlace(sim.world).villagers[id]?.body);
    if (a === undefined || b === undefined) throw new Error('facteur absent');
    const apart = Math.hypot(b.x - a.x, b.y - a.y);
    const dir = { x: (b.x - a.x) / apart, y: (b.y - a.y) / apart };
    // Trois secondes d'image: la respiration et les gestes d'attente bougent les bras.
    let closest = Infinity;
    for (let frame = 0; frame < 90; frame += 1) {
      layer.update({
        dt: 1 / 30,
        world: sim.world,
        place: currentPlace(sim.world),
        cameraYaw: 0,
      });
      if (frame % 15 !== 0) continue;
      const [first, second] = TWINS.map((id) => {
        const figure = root.getObjectByName(`personnage-${id}`);
        if (figure?.visible !== true) throw new Error(`${id} pas dessiné`);
        return drawnSpan(figure, dir);
      });
      if (first === undefined || second === undefined) throw new Error('facteur absent');
      closest = Math.min(closest, second.min - first.max);
    }
    layer.dispose();
    expect(closest, 'jour entre les deux corps (m)').toBeGreaterThan(0);
  });
});
