// Retour des gestes (CA-16): chaque clip de la liste des gestes a sa fiche, les retouches par
// objet s'appliquent, et un geste factice tiré du gabarit fait réagir l'objet touché et jette ses
// particules dans le lot partagé, sans autre changement; tout est rendu et libéré ensuite.
import { fileURLToPath } from 'node:url';
import { Group, Object3D, type Quaternion, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { loadContent, type Content } from '../../src/donnees/charger';
import type { ReadonlyWorld } from '../../src/etat/monde';
import { GestureFeedbackLayer, type GestureStage } from '../../src/rendu/gestes/couche';
import { feedbackFor, particleAt, reactionAt } from '../../src/rendu/gestes/retours';
import { GESTURE_FX } from '../../src/rendu/gestes/reglages';
import type { GameEvent } from '../../src/simulation/noyau/evenements';
import { createWorld } from '../../src/simulation/noyau/monde';
import { plan } from '../../outils/nouveau';
import { dataFiles, gameContent, MEMBERS, SEED } from '../aides';

const TEMPLATE_DIR = fileURLToPath(new URL('../../donnees/_gabarits/', import.meta.url));

/** Les données du jeu plus un retour factice tiré du gabarit (`pnpm nouveau retour-de-geste`). */
function withFactice(): Content {
  const files = dataFiles();
  for (const file of plan(TEMPLATE_DIR, 'retour-de-geste', 'geste-factice', null))
    files[file.path] = file.value;
  return loadContent(files);
}

interface Rig {
  layer: GestureFeedbackLayer;
  root: Group;
  emit: (event: GameEvent) => void;
  tree: Object3D;
  /** Pose de repos de l'arbre. */
  rest: Quaternion;
  stage: GestureStage;
  world: ReadonlyWorld;
}

function rig(content: Content): Rig {
  let listener: ((event: GameEvent) => void) | null = null;
  const view = {
    content,
    onEvent(l: (event: GameEvent) => void): () => void {
      listener = l;
      return () => {
        listener = null;
      };
    },
  };
  const root = new Group();
  const tree = new Object3D();
  tree.position.set(10.5, 0.2, 8.5);
  tree.rotation.y = Math.PI / 2;
  const stage: GestureStage = {
    objectOf: (id) => (id === 'chene' ? tree : null),
    groundAt: () => 0.2,
    playerPosition: () => ({ x: 10.5, y: 9.5 }),
  };
  const layer = new GestureFeedbackLayer(view, root, true);
  return {
    layer,
    root,
    tree,
    rest: tree.quaternion.clone(),
    stage,
    world: createWorld(content, SEED, MEMBERS),
    emit: (event) => listener?.(event),
  };
}

/** La liste des gestes: les clips des ressources et des briques de meubles (comme CA-16). */
function gestureClips(content: Content): Set<string> {
  const clips = new Set<string>();
  for (const r of Object.values(content.resources)) clips.add(r.clip);
  for (const p of Object.values(content.props))
    for (const b of p.bricks) if ('clip' in b && typeof b.clip === 'string') clips.add(b.clip);
  return clips;
}

describe('retour des gestes', () => {
  const content = gameContent();

  it('chaque clip de la liste des gestes a sa fiche, avec une réaction et des particules', () => {
    const clips = [...gestureClips(content)].sort();
    expect(clips).toEqual(expect.arrayContaining(['chop', 'dig', 'pickup', 'shake', 'wash']));
    for (const clip of clips) {
      const def = content.gestureFeedback[clip];
      expect(def, clip).toBeDefined();
      expect(def?.reaction, clip).not.toBeNull();
      expect(def?.particles, clip).not.toBeNull();
      // Une réaction courte (0,2 à 0,4 s), des gerbes qui tiennent dans le lot.
      expect(def?.reaction?.seconds ?? 0, clip).toBeGreaterThanOrEqual(0.2);
      expect(def?.reaction?.seconds ?? 1, clip).toBeLessThanOrEqual(0.4);
      expect(def?.particles?.count ?? 99, clip).toBeLessThanOrEqual(12);
    }
  });

  it('les retouches par objet: la ressource et le meuble remplacent les champs donnés', () => {
    const map = content.places['essai-gare']?.map;
    expect(map).toBeDefined();
    const place = { objects: map?.objects ?? [], placed: [] };
    const autumn = feedbackFor(
      content,
      { objects: [{ id: 'p', type: 'pommier-d-automne' }], placed: [] },
      'shake',
      'p',
      'autumn',
    );
    // Le meuble porte la brique de récolte de la ressource, qui donne ses feuilles rousses; le
    // reste de la gerbe est celui du clip.
    expect(autumn?.particles?.colors).toEqual(
      content.resources['pommier-d-automne']?.feedback?.particles?.colors,
    );
    expect(autumn?.particles?.colors).not.toEqual(content.gestureFeedback.shake?.particles?.colors);
    expect(autumn?.particles?.count).toBe(content.gestureFeedback.shake?.particles?.count);
    const tree = feedbackFor(content, place, 'chop', 'gros-chene', null);
    expect(tree?.reaction?.tilt).toBe(0.6);
    expect(tree?.reaction?.cycles).toBe(content.gestureFeedback.chop?.reaction?.cycles);
    const field = feedbackFor(
      content,
      { objects: [], placed: [{ id: 'pose-1', type: 'terre-cultivable' }] },
      'dig',
      'pose-1',
      null,
    );
    expect(field?.reaction).toBeNull();
    expect(field?.particles?.shape).toBe('clod');
    expect(feedbackFor(content, place, 'clip-inconnu', 'chene', null)).toBeNull();
  });

  it('une retouche limitée à des saisons: le pommier secoué jette du roux en automne, du vert ailleurs', () => {
    const orchard = { objects: [{ id: 'p', type: 'pommier-d-automne' }], placed: [] };
    const base = content.gestureFeedback.shake?.particles?.colors;
    const roux = content.resources['pommier-d-automne']?.feedback?.particles?.colors;
    expect(content.resources['pommier-d-automne']?.feedback?.seasons).toEqual(['autumn']);
    expect(roux).not.toEqual(base);
    for (const season of ['spring', 'summer', 'winter'] as const)
      expect(feedbackFor(content, orchard, 'shake', 'p', season)?.particles?.colors).toEqual(base);
    expect(feedbackFor(content, orchard, 'shake', 'p', 'autumn')?.particles?.colors).toEqual(roux);
    // Sans retouche saisonnière (chêne), toutes saisons.
    expect(feedbackFor(content, orchard, 'shake', 'p', null)?.particles?.colors).toEqual(roux);
  });

  it('pure: la réaction revient à zéro, les particules s’éteignent, et rien n’est tiré au hasard', () => {
    const chop = content.gestureFeedback.chop;
    if (chop === undefined || chop.reaction === null || chop.particles === null)
      throw new Error('chop');
    const pose = { tilt: 0, dip: 0 };
    expect(Math.abs(reactionAt(chop.reaction, 0.05, pose).tilt)).toBeGreaterThan(0);
    expect(reactionAt(chop.reaction, chop.reaction.seconds, pose)).toEqual({ tilt: 0, dip: 0 });
    const out = () => ({ x: 0, y: 0, z: 0, size: 0, alpha: 0, spin: 0, color: 0 });
    const origin = { x: 1, z: 2, floor: 0.5 };
    const a = particleAt(chop.particles, 42, 3, 0.2, origin, out());
    const b = particleAt(chop.particles, 42, 3, 0.2, origin, out());
    expect(a).toEqual(b);
    expect(a.alpha).toBeGreaterThan(0);
    expect(a.y).toBeGreaterThanOrEqual(origin.floor);
    expect(particleAt(chop.particles, 42, 3, chop.particles.seconds, origin, out()).alpha).toBe(0);
  });

  it('un geste factice tiré du gabarit fait réagir l’objet et jette ses particules, puis tout revient', () => {
    const factice = withFactice();
    const def = factice.gestureFeedback['geste-factice'];
    expect(def?.reaction).not.toBeNull();
    const { layer, root, tree, stage, world, emit } = rig(factice);
    const rest = tree.quaternion.clone();
    const restY = tree.position.y;
    // Avant tout geste: le lot est créé à l'entrée du lieu, affiché une image (chauffe), puis caché.
    layer.update(1 / 60, world, stage);
    expect(layer.stats()).toMatchObject({ bursts: 0, reactions: 0, quads: 0 });
    layer.update(1 / 60, world, stage);
    expect(layer.stats().drawn).toBe(false);

    emit({ type: 'gesture_done', player: 0, clip: 'geste-factice', target: 'chene' });
    layer.update(1 / 60, world, stage);
    expect(layer.stats()).toMatchObject({
      bursts: 1,
      reactions: 1,
      quads: def?.particles?.count,
      drawn: true,
    });
    // Le coup est porté au sud de l'arbre (joueur en y + 1): l'arbre penche vers le nord, il ne grandit pas.
    for (let i = 0; i < 4; i += 1) layer.update(1 / 60, world, stage);
    expect(tree.quaternion.angleTo(rest)).toBeGreaterThan(0.005);
    expect(tree.position.y).toBeLessThan(restY);
    expect(tree.scale.toArray()).toEqual([1, 1, 1]);
    const tilt = tree.quaternion.clone().multiply(rest.clone().invert());
    expect(new Vector3(0, 1, 0).applyQuaternion(tilt).z).toBeLessThan(0);

    // Après la réaction et la vie des particules: pose de repos exacte, lot caché, aucun quad.
    for (let i = 0; i < 60; i += 1) layer.update(1 / 60, world, stage);
    expect(tree.quaternion.equals(rest)).toBe(true);
    expect(tree.position.y).toBe(restY);
    expect(layer.stats()).toEqual({ bursts: 0, reactions: 0, quads: 0, drawn: false });

    // Sortie du lieu: géométrie et matière libérées, le lot quitte la scène.
    const batch = layer.batch();
    if (batch === null) throw new Error('lot absent');
    let freed = 0;
    batch.geometry.addEventListener('dispose', () => (freed += 1));
    (batch.material as unknown as Group).addEventListener('dispose', () => (freed += 1));
    layer.release();
    expect(freed).toBe(2);
    expect(root.children).toEqual([]);
    expect(layer.batch()).toBeNull();
    layer.dispose();
    // Plus abonné: un geste après la fin ne fait rien.
    emit({ type: 'gesture_done', player: 0, clip: 'geste-factice', target: 'chene' });
    expect(layer.stats().bursts).toBe(0);
  });

  it('couleur: chaque particule est écrite telle que sa fiche, à moins de 10 % sur chaque canal (revue 7, N23)', () => {
    const channels = (hex: string): number[] =>
      [1, 3, 5].map((i) => Number.parseInt(hex.slice(i, i + 2), 16) / 255);
    for (const [clip, def] of Object.entries(content.gestureFeedback)) {
      if (def.particles === null || def.moment !== 'done') continue;
      const { layer, stage, world, emit } = rig(content);
      layer.update(1 / 60, world, stage);
      emit({ type: 'gesture_done', player: 0, clip, target: 'chene' });
      layer.update(1 / 60, world, stage);
      const tint = layer.batch()?.geometry.getAttribute('aTint');
      if (tint === undefined) throw new Error('lot absent');
      const wanted = def.particles.colors.map(channels);
      expect(layer.stats().quads, clip).toBe(def.particles.count);
      for (let q = 0; q < def.particles.count; q += 1) {
        const got = [tint.getX(q), tint.getY(q), tint.getZ(q)];
        const near = wanted.some((c) => c.every((v, k) => Math.abs((got[k] ?? 9) - v) <= 0.1));
        expect(near, `${clip}: quad ${String(q)} ${got.join(',')}`).toBe(true);
      }
      layer.dispose();
    }
  });

  it('même image chez l’hôte et l’invité, plafond du lot tenu, coupé par l’option des effets', () => {
    const a = rig(content);
    const b = rig(content);
    const event: GameEvent = { type: 'gesture_done', player: 1, clip: 'shake', target: 'chene' };
    for (const side of [a, b]) {
      side.layer.update(1 / 60, side.world, side.stage);
      side.emit(event);
      for (let i = 0; i < 10; i += 1) side.layer.update(1 / 60, side.world, side.stage);
    }
    const arrays = (r: Rig): number[] =>
      Object.values(r.layer.batch()?.geometry.attributes ?? {}).flatMap((attr) =>
        Array.from(attr.array as Float32Array),
      );
    expect(arrays(a)).toEqual(arrays(b));
    expect(a.tree.quaternion.equals(b.tree.quaternion)).toBe(true);

    // Une volée de gestes: jamais plus de quads que le plafond.
    for (let i = 0; i < 20; i += 1)
      a.emit({ type: 'gesture_done', player: 0, clip: 'shake', target: 'chene' });
    a.layer.update(1 / 60, a.world, a.stage);
    expect(a.layer.stats().quads).toBeLessThanOrEqual(GESTURE_FX.maxParticles);

    // Effets coupés: l'arbre revient tout de suite à sa pose, plus rien n'est dessiné.
    expect(b.tree.quaternion.equals(b.rest)).toBe(false);
    b.layer.setEnabled(false);
    expect(b.tree.quaternion.equals(b.rest)).toBe(true);
    b.layer.update(1 / 60, b.world, b.stage);
    expect(b.layer.stats()).toMatchObject({ bursts: 0, reactions: 0, drawn: false });
    b.emit(event);
    b.layer.update(1 / 60, b.world, b.stage);
    expect(b.layer.stats().bursts).toBe(0);
    a.layer.dispose();
    b.layer.dispose();
  });
});
