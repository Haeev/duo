// Le liseré noir du pied d'un objet se trace au ras du sol, jamais autour du pivot d'une pièce
// mobile: une encolure de vache portait un collier (matiere.ts, `vFoot`). Chaque pièce dit donc au
// nuanceur de combien son pivot est au-dessus du pied de son modèle.
//
// ATTENDU ROUGE: `it.fails` tant que `matiere.ts` est pris par le chantier du relief. Le correctif
// retire les `.fails`, rien d'autre.
import { BoxGeometry, Float32BufferAttribute, Group, Mesh, MeshBasicMaterial } from 'three';
import { describe, expect, it } from 'vitest';
import { createInkUniforms, InkMaterial } from '../../src/rendu/encre/matiere';
import { mergeNamed } from '../../src/rendu/lieu/decors';

const cloth = new MeshBasicMaterial({ name: 'etoffe' });

function block(): Mesh {
  const box = new BoxGeometry(1, 1, 1);
  box.deleteAttribute('uv');
  const white = new Float32Array(box.getAttribute('position').count * 3).fill(1);
  box.setAttribute('color', new Float32BufferAttribute(white, 3));
  return new Mesh(box, cloth);
}

/** Une bête: la tête à 1,10 m, et une clochette portée par la tête, 0,20 m plus bas que son pivot. */
function beast(): Group {
  const root = new Group();
  root.name = 'bete';
  const head = new Group();
  head.name = 'tete';
  head.position.set(0, 1.1, 0.7);
  const bell = new Group();
  bell.name = 'clochette';
  bell.position.set(0, -0.2, 0.1);
  bell.add(block());
  head.add(block(), bell);
  root.add(block(), head);
  return root;
}

/** Ce que le nuanceur ajoute à la hauteur au-dessus du pivot, pour l'objet dessiné. */
function riseShown(name: string): unknown {
  const made = mergeNamed(beast(), 1, { etoffe: { layer: 'plain' } }, ['tete', 'clochette']);
  const drawn = name === 'bete' ? made : made?.getObjectByName(name);
  if (!(drawn instanceof Mesh)) throw new Error(`pièce absente: ${name}`);
  const material = new InkMaterial(createInkUniforms());
  // La copie qu'on pose dans la scène garde ce que dit le modèle.
  material.onBeforeRender(null, null, null, null, drawn.clone());
  return material.uniforms.uRise?.value;
}

describe('pied des pièces mobiles', () => {
  it.fails('la tête dit la hauteur de son pivot, le corps rien', () => {
    expect(riseShown('tete')).toBeCloseTo(1.1, 6);
    expect(riseShown('bete')).toBe(0);
  });

  it.fails('une pièce portée par une autre compte toute la hauteur jusqu’au pied du modèle', () => {
    expect(riseShown('clochette')).toBeCloseTo(0.9, 6);
  });

  it.fails('le nuanceur compte le pied depuis le bas du modèle', () => {
    const { vertexShader } = new InkMaterial(createInkUniforms());
    expect(vertexShader).toMatch(/vFoot = world\.y - origin\.y \+ uRise;/);
  });
});
